from __future__ import annotations

import logging
import math
import re
import uuid
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

import psycopg
from pgvector.psycopg import register_vector_async
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from app.schemas.ai_contracts import IngestPropertyInput

if TYPE_CHECKING:
    from app.observability.tracer import TraceHandle
    from app.services.chunking import ChunkCandidate

logger = logging.getLogger("aashvo.ai.db")

_WORD_RE = re.compile(r"[a-z0-9]+")


def _safe_uuid_or_none(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return str(uuid.UUID(value))
    except ValueError:
        return None


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na <= 1e-12 or nb <= 1e-12:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


@dataclass(frozen=True)
class SearchFilters:
    city: str | None = None
    locality: str | None = None
    category: str | None = None
    room_type: str | None = None
    max_rent: float | None = None
    meals_offered: str | None = None
    include_policies: bool = True


@dataclass(frozen=True)
class RetrievedChunk:
    chunk_id: str
    source_type: str
    source_id: str
    title: str
    content: str
    metadata: dict[str, Any]
    score: float


@dataclass
class _MemoryChunkRecord:
    chunk_id: str
    source_type: str
    source_id: str
    chunk_index: int
    title: str
    content: str
    metadata: dict[str, Any]
    content_hash: str
    embedding_model: str
    embedding: list[float]


class _InMemoryStore:
    """Thread-safe / single-process fallback mirroring pgvector + FTS Hybrid RRF semantics."""

    def __init__(self) -> None:
        self.chunks: dict[tuple[str, str, int], _MemoryChunkRecord] = {}
        self.pending_actions: dict[str, dict[str, Any]] = {}
        self.telemetry_logs: list[dict[str, Any]] = []

    def upsert(self, candidate: ChunkCandidate, embedding: list[float], model: str) -> tuple[bool, bool]:
        key = (candidate.source_type, candidate.source_id, candidate.chunk_index)
        existing = self.chunks.get(key)
        if (
            existing
            and existing.content_hash == candidate.content_hash
            and existing.embedding_model == model
        ):
            return False, True
        chunk_id = existing.chunk_id if existing else str(uuid.uuid4())
        self.chunks[key] = _MemoryChunkRecord(
            chunk_id=chunk_id,
            source_type=candidate.source_type,
            source_id=candidate.source_id,
            chunk_index=candidate.chunk_index,
            title=candidate.title,
            content=candidate.content,
            metadata=candidate.metadata,
            content_hash=candidate.content_hash,
            embedding_model=model,
            embedding=embedding,
        )
        return True, False

    def hybrid_search(
        self,
        *,
        query_text: str,
        query_embedding: list[float],
        filters: SearchFilters,
        top_k: int,
    ) -> list[RetrievedChunk]:
        q_terms = {t for t in _WORD_RE.findall(query_text.lower()) if len(t) >= 2}
        eligible: list[_MemoryChunkRecord] = []
        for rec in self.chunks.values():
            if not filters.include_policies and rec.source_type != "property_listing":
                continue
            if rec.source_type == "property_listing":
                meta = rec.metadata
                if filters.city and str(meta.get("city", "")).lower() != filters.city.lower():
                    continue
                if filters.locality and filters.locality.lower() not in str(meta.get("locality", "")).lower():
                    continue
                if filters.category and meta.get("category") != filters.category:
                    continue
                if filters.room_type and meta.get("roomType") != filters.room_type:
                    continue
                if filters.max_rent is not None and float(meta.get("rentAmount", 0)) > filters.max_rent:
                    continue
                if filters.meals_offered and meta.get("mealsOffered") != filters.meals_offered:
                    continue
            eligible.append(rec)

        if not eligible:
            return []

        vec_ranked = sorted(
            eligible,
            key=lambda r: _cosine_similarity(query_embedding, r.embedding),
            reverse=True,
        )[:24]

        def _lex_score(rec: _MemoryChunkRecord) -> float:
            haystack = f"{rec.title} {rec.content}".lower()
            if not q_terms:
                return 0.0
            hits = sum(1 for t in q_terms if t in haystack)
            return hits / max(1, len(q_terms))

        lex_ranked = sorted(
            [r for r in eligible if _lex_score(r) > 0],
            key=_lex_score,
            reverse=True,
        )[:24]

        rrf_k = 60.0
        scores: dict[str, float] = {}
        by_id: dict[str, _MemoryChunkRecord] = {}
        for rank, rec in enumerate(vec_ranked, start=1):
            by_id[rec.chunk_id] = rec
            scores[rec.chunk_id] = scores.get(rec.chunk_id, 0.0) + (1.0 / (rrf_k + rank))
        for rank, rec in enumerate(lex_ranked, start=1):
            by_id[rec.chunk_id] = rec
            scores[rec.chunk_id] = scores.get(rec.chunk_id, 0.0) + (1.0 / (rrf_k + rank))

        sorted_ids = sorted(scores.keys(), key=lambda cid: scores[cid], reverse=True)[:top_k]
        max_possible = (2.0 / (rrf_k + 1.0)) if sorted_ids else 1.0
        return [
            RetrievedChunk(
                chunk_id=cid,
                source_type=by_id[cid].source_type,
                source_id=by_id[cid].source_id,
                title=by_id[cid].title,
                content=by_id[cid].content,
                metadata=by_id[cid].metadata,
                score=round(min(0.999, scores[cid] / max_possible), 4),
            )
            for cid in sorted_ids
        ]


class VectorStore:
    """Async pgvector + PostgreSQL store with clean in-memory parity when DATABASE_URL is absent."""

    def __init__(self, database_url: str | None = None) -> None:
        self._database_url = database_url
        self._pool: AsyncConnectionPool[Any] | None = None
        self._memory = _InMemoryStore()

    @property
    def is_postgres_configured(self) -> bool:
        return bool(self._database_url)

    @property
    def pool(self) -> AsyncConnectionPool[Any] | None:
        return self._pool

    async def startup(self) -> None:
        if not self._database_url or self._pool is not None:
            return

        async def _configure(conn: psycopg.AsyncConnection[Any]) -> None:
            await register_vector_async(conn)

        self._pool = AsyncConnectionPool(
            conninfo=self._database_url,
            min_size=1,
            max_size=6,
            timeout=10.0,
            open=False,
            configure=_configure,
            kwargs={"row_factory": dict_row},
        )
        await self._pool.open()
        logger.info("pgvector_pool_started")

    async def shutdown(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None
            logger.info("pgvector_pool_closed")

    async def health_check(self) -> dict[str, Any]:
        if not self._database_url:
            return {"status": "degraded_in_memory", "pgvector": False, "chunks": len(self._memory.chunks)}
        if self._pool is None:
            return {"status": "not_initialized", "pgvector": False}
        async with self._pool.connection() as conn, conn.cursor() as cur:
            await cur.execute(
                "SELECT COUNT(*) AS chunk_count FROM ai_document_chunks"
            )
            row = await cur.fetchone()
            return {
                "status": "ok",
                "pgvector": True,
                "chunks": int(row["chunk_count"]) if row else 0,
            }

    async def upsert_chunks(
        self,
        items: list[tuple[ChunkCandidate, list[float], str]],
    ) -> tuple[int, int]:
        """Returns (indexed_count, skipped_unchanged_count)."""
        if not items:
            return 0, 0
        if self._pool is None:
            indexed = 0
            skipped = 0
            for cand, vec, model in items:
                changed, skip = self._memory.upsert(cand, vec, model)
                if changed:
                    indexed += 1
                if skip:
                    skipped += 1
            return indexed, skipped

        indexed = 0
        skipped = 0
        async with self._pool.connection() as conn:
            async with conn.cursor() as cur:
                for cand, vec, model in items:
                    await cur.execute(
                        """
                        SELECT content_hash, embedding_model
                        FROM ai_document_chunks
                        WHERE source_type = %s AND source_id = %s AND chunk_index = %s
                        """,
                        (cand.source_type, cand.source_id, cand.chunk_index),
                    )
                    existing = await cur.fetchone()
                    if (
                        existing
                        and existing["content_hash"] == cand.content_hash
                        and existing["embedding_model"] == model
                    ):
                        skipped += 1
                        continue

                    await cur.execute(
                        """
                        INSERT INTO ai_document_chunks (
                          source_type, source_id, chunk_index, title, content,
                          metadata, content_hash, embedding_model, embedding, updated_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s::vector, CURRENT_TIMESTAMP)
                        ON CONFLICT (source_type, source_id, chunk_index)
                        DO UPDATE SET
                          title = EXCLUDED.title,
                          content = EXCLUDED.content,
                          metadata = EXCLUDED.metadata,
                          content_hash = EXCLUDED.content_hash,
                          embedding_model = EXCLUDED.embedding_model,
                          embedding = EXCLUDED.embedding,
                          updated_at = CURRENT_TIMESTAMP
                        """,
                        (
                            cand.source_type,
                            cand.source_id,
                            cand.chunk_index,
                            cand.title[:240],
                            cand.content,
                            Jsonb(cand.metadata),
                            cand.content_hash,
                            model[:64],
                            vec,
                        ),
                    )
                    indexed += 1
            await conn.commit()
        return indexed, skipped

    async def hybrid_search(
        self,
        *,
        query_text: str,
        query_embedding: list[float],
        filters: SearchFilters,
        top_k: int = 5,
    ) -> list[RetrievedChunk]:
        if self._pool is None:
            return self._memory.hybrid_search(
                query_text=query_text,
                query_embedding=query_embedding,
                filters=filters,
                top_k=top_k,
            )

        filter_clauses: list[str] = []
        filter_params: list[Any] = []
        if not filters.include_policies:
            filter_clauses.append("source_type = 'property_listing'")
        else:
            filter_clauses.append("source_type IN ('property_listing', 'faq_policy', 'safety_guideline')")

        # Apply structured listing filters only to property chunks while letting policies stay eligible when enabled.
        listing_predicates: list[str] = []
        if filters.city:
            listing_predicates.append("LOWER(metadata->>'city') = LOWER(%s)")
            filter_params.append(filters.city)
        if filters.locality:
            listing_predicates.append("LOWER(metadata->>'locality') LIKE LOWER(%s)")
            filter_params.append(f"%{filters.locality}%")
        if filters.category:
            listing_predicates.append("metadata->>'category' = %s")
            filter_params.append(filters.category)
        if filters.room_type:
            listing_predicates.append("metadata->>'roomType' = %s")
            filter_params.append(filters.room_type)
        if filters.max_rent is not None:
            listing_predicates.append("(metadata->>'rentAmount')::numeric <= %s")
            filter_params.append(filters.max_rent)
        if filters.meals_offered:
            listing_predicates.append("metadata->>'mealsOffered' = %s")
            filter_params.append(filters.meals_offered)

        if listing_predicates:
            joined = " AND ".join(listing_predicates)
            filter_clauses.append(f"(source_type <> 'property_listing' OR ({joined}))")

        where_sql = " AND ".join(filter_clauses)

        sql = f"""
        WITH filtered AS (
          SELECT id, source_type, source_id, title, content, metadata, embedding
          FROM ai_document_chunks
          WHERE {where_sql}
        ),
        vector_hits AS (
          SELECT id,
                 ROW_NUMBER() OVER (ORDER BY embedding <=> %s::vector ASC) AS v_rank
          FROM filtered
          WHERE embedding IS NOT NULL
          LIMIT 24
        ),
        fts_hits AS (
          SELECT id,
                 ROW_NUMBER() OVER (
                   ORDER BY ts_rank_cd(to_tsvector('english', content), websearch_to_tsquery('english', %s)) DESC
                 ) AS f_rank
          FROM filtered
          WHERE to_tsvector('english', content) @@ websearch_to_tsquery('english', %s)
          LIMIT 24
        ),
        combined AS (
          SELECT COALESCE(v.id, f.id) AS chunk_id,
                 (COALESCE(1.0 / (60.0 + v.v_rank), 0.0) + COALESCE(1.0 / (60.0 + f.f_rank), 0.0)) AS rrf_score
          FROM vector_hits v
          FULL OUTER JOIN fts_hits f ON v.id = f.id
        )
        SELECT f.id::text AS chunk_id,
               f.source_type,
               f.source_id,
               f.title,
               f.content,
               f.metadata,
               c.rrf_score
        FROM combined c
        JOIN filtered f ON f.id = c.chunk_id
        ORDER BY c.rrf_score DESC
        LIMIT %s;
        """

        params = [*filter_params, query_embedding, query_text, query_text, top_k]
        async with self._pool.connection() as conn, conn.cursor() as cur:
            await cur.execute(sql, params)
            rows = await cur.fetchall()

        max_possible = 2.0 / 61.0
        results: list[RetrievedChunk] = []
        for row in rows:
            raw_score = float(row["rrf_score"] or 0.0)
            norm_score = round(min(0.999, raw_score / max_possible), 4)
            results.append(
                RetrievedChunk(
                    chunk_id=str(row["chunk_id"]),
                    source_type=str(row["source_type"]),
                    source_id=str(row["source_id"]),
                    title=str(row["title"]),
                    content=str(row["content"]),
                    metadata=dict(row["metadata"] or {}),
                    score=norm_score,
                )
            )
        return results

    async def fetch_active_public_properties(self) -> list[IngestPropertyInput]:
        """Reads public, non-PII columns of approved active properties directly for sync_from_db."""
        if self._pool is None:
            return []
        sql = """
        SELECT id::text AS id,
               title,
               description,
               category::text AS category,
               property_type::text AS property_type,
               room_type::text AS room_type,
               furnishing::text AS furnishing,
               locality,
               city,
               state,
               rent_amount,
               deposit_amount,
               maintenance_charge,
               brokerage_fee,
               provider_type::text AS provider_type,
               gender_preference::text AS gender_preference,
               amenities,
               house_rules,
               family_lives_on_property,
               meals_offered::text AS meals_offered
        FROM properties
        WHERE status = 'active'
        ORDER BY updated_at DESC
        LIMIT 250;
        """
        async with self._pool.connection() as conn, conn.cursor() as cur:
            await cur.execute(sql)
            rows = await cur.fetchall()

        properties: list[IngestPropertyInput] = []
        for r in rows:
            properties.append(
                IngestPropertyInput(
                    id=str(r["id"]),
                    title=str(r["title"]),
                    description=str(r["description"]),
                    category=str(r["category"]),
                    propertyType=str(r["property_type"]),
                    roomType=str(r["room_type"]),
                    furnishing=str(r["furnishing"]),
                    locality=str(r["locality"]),
                    city=str(r["city"]),
                    state=str(r["state"]),
                    rentAmount=float(r["rent_amount"]),
                    depositAmount=float(r["deposit_amount"]),
                    maintenanceCharge=float(r["maintenance_charge"]),
                    brokerageFee=float(r["brokerage_fee"]),
                    providerType=str(r["provider_type"]),
                    genderPreference=str(r["gender_preference"]),
                    amenities=list(r["amenities"] or []),
                    houseRules=list(r["house_rules"] or []),
                    familyLivesOnProperty=bool(r["family_lives_on_property"]),
                    mealsOffered=str(r["meals_offered"]),
                )
            )
        return properties

    async def create_pending_action(
        self,
        *,
        workflow_type: str,
        target_entity_type: str,
        target_entity_id: str | None,
        requested_by: str | None,
        thread_id: str | None,
        proposed_payload: dict[str, Any],
        diff_summary: str,
        confidence_score: float,
        citations: list[dict[str, Any]],
        status: str = "pending_approval",
    ) -> str:
        proposal_id = str(uuid.uuid4())
        if self._pool is None:
            self._memory.pending_actions[proposal_id] = {
                "id": proposal_id,
                "workflow_type": workflow_type,
                "target_entity_type": target_entity_type,
                "target_entity_id": target_entity_id,
                "requested_by": requested_by,
                "thread_id": thread_id,
                "status": status,
                "proposed_payload": proposed_payload,
                "diff_summary": diff_summary,
                "confidence_score": confidence_score,
                "citations": citations,
            }
            return proposal_id

        async with self._pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO ai_pending_actions (
                      id, workflow_type, target_entity_type, target_entity_id, requested_by,
                      thread_id, status, proposed_payload, diff_summary, confidence_score,
                      citations, expires_at
                    )
                    VALUES (
                      %s::uuid, %s, %s, %s::uuid, %s::uuid, %s, %s, %s, %s, %s, %s,
                      CURRENT_TIMESTAMP + INTERVAL '7 days'
                    )
                    """,
                    (
                        proposal_id,
                        workflow_type[:48],
                        target_entity_type[:48],
                        _safe_uuid_or_none(target_entity_id),
                        _safe_uuid_or_none(requested_by),
                        thread_id,
                        status,
                        Jsonb(proposed_payload),
                        diff_summary,
                        round(max(0.0, min(1.0, confidence_score)), 3),
                        Jsonb(citations),
                    ),
                )
            await conn.commit()
        return proposal_id

    async def insert_telemetry_log(self, handle: TraceHandle) -> None:
        if self._pool is None:
            self._memory.telemetry_logs.append(
                {
                    "request_id": handle.request_id,
                    "feature": handle.feature,
                    "model": handle.model,
                    "latency_ms": handle.latency_ms,
                    "estimated_cost_usd": handle.estimated_cost_usd,
                    "fallback_used": handle.fallback_used,
                    "injection_blocked": handle.injection_blocked,
                    "status": handle.status,
                }
            )
            return

        async with self._pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    INSERT INTO ai_telemetry_logs (
                      request_id, feature, model, user_id, input_tokens, output_tokens,
                      embedding_tokens, estimated_cost_usd, latency_ms, retrieval_ms,
                      generation_ms, fallback_used, injection_blocked, langfuse_trace_id,
                      status, error_code
                    )
                    VALUES (%s, %s, %s, %s::uuid, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        handle.request_id[:64],
                        handle.feature[:48],
                        handle.model[:64],
                        _safe_uuid_or_none(handle.user_id),
                        max(0, handle.input_tokens),
                        max(0, handle.output_tokens),
                        max(0, handle.embedding_tokens),
                        handle.estimated_cost_usd,
                        max(0, handle.latency_ms),
                        handle.retrieval_ms,
                        handle.generation_ms,
                        handle.fallback_used,
                        handle.injection_blocked,
                        handle.trace_id[:120] if handle.trace_id else None,
                        handle.status[:32],
                        handle.error_code[:64] if handle.error_code else None,
                    ),
                )
            await conn.commit()

    async def get_metrics_overview(self) -> dict[str, Any]:
        if self._pool is None:
            logs = self._memory.telemetry_logs
            total = len(logs)
            avg_lat = int(sum(x["latency_ms"] for x in logs) / total) if total else 0
            total_cost = round(sum(float(x["estimated_cost_usd"]) for x in logs), 6)
            fallbacks = sum(1 for x in logs if x["fallback_used"])
            blocked = sum(1 for x in logs if x["injection_blocked"])
            pending = sum(1 for p in self._memory.pending_actions.values() if p["status"] == "pending_approval")
            return {
                "storageMode": "in_memory_fallback",
                "totalRequests": total,
                "indexedChunks": len(self._memory.chunks),
                "pendingApprovals": pending,
                "avgLatencyMs": avg_lat,
                "totalEstimatedCostUsd": total_cost,
                "fallbackRate": round(fallbacks / total, 4) if total else 0.0,
                "injectionBlockedCount": blocked,
            }

        async with self._pool.connection() as conn, conn.cursor() as cur:
            await cur.execute(
                """
                SELECT
                  COUNT(*)::int AS total_requests,
                  COALESCE(ROUND(AVG(latency_ms))::int, 0) AS avg_latency_ms,
                  COALESCE(SUM(estimated_cost_usd), 0)::float AS total_cost,
                  COALESCE(SUM(CASE WHEN fallback_used THEN 1 ELSE 0 END), 0)::int AS fallback_count,
                  COALESCE(SUM(CASE WHEN injection_blocked THEN 1 ELSE 0 END), 0)::int AS blocked_count
                FROM ai_telemetry_logs
                """
            )
            t_row = await cur.fetchone() or {}
            await cur.execute("SELECT COUNT(*)::int AS cnt FROM ai_document_chunks")
            c_row = await cur.fetchone() or {}
            await cur.execute(
                "SELECT COUNT(*)::int AS cnt FROM ai_pending_actions WHERE status = 'pending_approval'"
            )
            p_row = await cur.fetchone() or {}

        total = int(t_row.get("total_requests", 0) or 0)
        fallbacks = int(t_row.get("fallback_count", 0) or 0)
        return {
            "storageMode": "neon_pgvector",
            "totalRequests": total,
            "indexedChunks": int(c_row.get("cnt", 0) or 0),
            "pendingApprovals": int(p_row.get("cnt", 0) or 0),
            "avgLatencyMs": int(t_row.get("avg_latency_ms", 0) or 0),
            "totalEstimatedCostUsd": round(float(t_row.get("total_cost", 0.0) or 0.0), 6),
            "fallbackRate": round(fallbacks / total, 4) if total else 0.0,
            "injectionBlockedCount": int(t_row.get("blocked_count", 0) or 0),
        }
