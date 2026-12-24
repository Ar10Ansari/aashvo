from __future__ import annotations

import time

from app.db.vector_store import VectorStore
from app.llm.gemini_client import GeminiGateway
from app.schemas.ai_contracts import IngestFaqInput, IngestRequest, IngestResponse
from app.services.chunking import ChunkCandidate, build_faq_chunks, build_property_chunk

DEFAULT_AASHVO_POLICIES: list[IngestFaqInput] = [
    IngestFaqInput(
        id="policy-zero-brokerage",
        sourceType="faq_policy",
        category="pricing_and_brokerage",
        title="Aashvo Direct Owner Zero Brokerage Policy",
        content=(
            "Aashvo connects renters directly with verified property owners and resident families. "
            "Properties marked brokerage_fee = 0 carry zero brokerage commission. Verified landlords "
            "and co-living hosts publish transparent monthly rent, security deposit, and maintenance charges upfront."
        ),
    ),
    IngestFaqInput(
        id="policy-safety-privacy",
        sourceType="safety_guideline",
        category="safety_and_privacy",
        title="Exact Address Masking & Safe Visit Protocol",
        content=(
            "To protect residents and hosts, Aashvo keeps exact street addresses hidden from public search views "
            "and AI search answers. Only verified city and locality names appear publicly until an inquiry is shared "
            "and an in-person inspection is mutually scheduled through Aashvo Connect."
        ),
    ),
    IngestFaqInput(
        id="policy-family-stays",
        sourceType="faq_policy",
        category="family_stays",
        title="Family Stays, Paying Guest & Home-Cooked Meals",
        content=(
            "Family Stays on Aashvo are verified homes where a host family lives on the property and may offer "
            "home-cooked meals (included or optional extra). House rules covering visitors, kitchen access, and "
            "quiet hours are clearly stated on each listing before booking."
        ),
    ),
    IngestFaqInput(
        id="policy-flatmate-matching",
        sourceType="faq_policy",
        category="flatmate_connect",
        title="7-Dimension Compatibility Matching & Split Expenses",
        content=(
            "Aashvo Connect scores compatibility across seven dimensions: budget, location, lifestyle, "
            "food habits, sleep schedule, move-in date, and shared interests. "
            "Co-living roommates can coordinate monthly utility splits transparently."
        ),
    ),
    IngestFaqInput(
        id="policy-support-sla",
        sourceType="safety_guideline",
        category="trust_and_safety",
        title="Support Ticket Escalation, Verification & Deposit Disputes",
        content=(
            "Trust and safety issues including misleading listings, emergency lockouts, harassment, or deposit "
            "refund disputes are tagged urgent and escalated directly to human Aashvo moderators. AI support drafts "
            "always require explicit moderator approval before any message reaches a user."
        ),
    ),
]


class IngestionService:
    """Chunks, masks, embeds (Gemini MRL 768d), and idempotently upserts knowledge into pgvector."""

    def __init__(self, store: VectorStore, gateway: GeminiGateway) -> None:
        self._store = store
        self._gateway = gateway

    async def ensure_default_policies(self) -> None:
        """Seeds bundled Aashvo FAQ & Safety policies once if not yet indexed."""
        await self.ingest(IngestRequest(faqs=DEFAULT_AASHVO_POLICIES, syncFromDb=False))

    async def ingest(self, request: IngestRequest) -> IngestResponse:
        started = time.perf_counter()
        candidates: list[ChunkCandidate] = []

        properties = list(request.properties)
        if request.sync_from_db and self._store.is_postgres_configured:
            db_props = await self._store.fetch_active_public_properties()
            seen_ids = {p.id for p in properties}
            for prop in db_props:
                if prop.id not in seen_ids:
                    properties.append(prop)
                    seen_ids.add(prop.id)

        for prop in properties:
            candidates.append(build_property_chunk(prop))

        faqs = list(request.faqs) if request.faqs else (list(DEFAULT_AASHVO_POLICIES) if request.sync_from_db else [])
        for faq in faqs:
            candidates.extend(build_faq_chunks(faq))

        if not candidates:
            elapsed = int((time.perf_counter() - started) * 1000)
            return IngestResponse(
                indexedChunks=0,
                skippedUnchanged=0,
                embeddingModel="none",
                fallbackUsed=False,
                latencyMs=elapsed,
            )

        embed_res = await self._gateway.embed_texts(
            [c.content for c in candidates],
            task_type="RETRIEVAL_DOCUMENT",
        )
        items = list(zip(candidates, embed_res.vectors, [embed_res.model] * len(candidates), strict=True))
        indexed, skipped = await self._store.upsert_chunks(items)
        elapsed = int((time.perf_counter() - started) * 1000)

        return IngestResponse(
            indexedChunks=indexed,
            skippedUnchanged=skipped,
            embeddingModel=embed_res.model,
            fallbackUsed=embed_res.fallback_used,
            latencyMs=elapsed,
        )
