from __future__ import annotations

from unittest.mock import AsyncMock

import pytest

from app.core.config import Settings
from app.core.security import TrustedActor
from app.db.vector_store import VectorStore
from app.llm.gemini_client import EmbeddingCallResult, GeminiGateway, GenerationCallResult
from app.observability.tracer import AiTelemetryRecorder
from app.schemas.ai_contracts import (
    AiListingAnalyzeRequest,
    AiSearchRequest,
    IngestPropertyInput,
    IngestRequest,
)
from app.services.ingestion_service import DEFAULT_AASHVO_POLICIES, IngestionService
from app.services.listing_intelligence import ListingIntelligenceService
from app.services.rag_service import RagSearchService, _RagSynthesisSchema


@pytest.mark.asyncio
async def test_rag_offline_fallback_and_mocked_gemini_rejects_hallucinated_citations() -> None:
    settings = Settings(APP_ENV="test", DATABASE_URL=None, GEMINI_API_KEY=None)
    store = VectorStore(None)
    gateway = GeminiGateway(settings)
    telemetry = AiTelemetryRecorder(settings, store=store)
    ingestion = IngestionService(store=store, gateway=gateway)
    rag = RagSearchService(store=store, gateway=gateway, telemetry=telemetry, settings=settings)

    await ingestion.ingest(
        IngestRequest(
            properties=[
                IngestPropertyInput(
                    id="p-1",
                    title="Bright Room Sector 44",
                    description="Direct owner room with AC, WiFi, and zero brokerage.",
                    locality="Sector 44",
                    city="Gurugram",
                    rentAmount=15500,
                )
            ],
            faqs=DEFAULT_AASHVO_POLICIES,
        )
    )
    actor = TrustedActor(actor_id="00000000-0000-0000-0000-000000000099", actor_role="renter", request_id="req-1")

    offline_res = await rag.search(AiSearchRequest(query="Room in Sector 44 Gurugram", city="Gurugram"), actor)
    assert offline_res.fallback_used is True
    assert offline_res.grounded is True
    assert "p-1" in offline_res.matched_property_ids
    assert len(offline_res.citations) >= 1

    # Now mock live Gemini returning a hallucinated chunk ID alongside a valid answer
    live_gateway = GeminiGateway(settings)
    live_gateway.embed_texts = AsyncMock(  # type: ignore[method-assign]
        return_value=EmbeddingCallResult(
            vectors=(await gateway.embed_texts(["Room in Sector 44 Gurugram"], task_type="RETRIEVAL_QUERY")).vectors,
            model="gemini-embedding-001",
            token_count=12,
            fallback_used=False,
            estimated_cost_usd=0.000002,
        )
    )
    live_gateway.generate_structured = AsyncMock(  # type: ignore[method-assign]
        return_value=GenerationCallResult(
            parsed=_RagSynthesisSchema(
                answer="Bright Room Sector 44 is listed at Rs 15500/mo with zero brokerage.",
                cited_chunk_ids=["non-existent-fake-chunk-id"],
                confidence_score=0.91,
            ),
            raw_text="{}",
            model="gemini-2.5-flash",
            input_tokens=150,
            output_tokens=40,
            fallback_used=False,
            estimated_cost_usd=0.000047,
        )
    )
    mocked_rag = RagSearchService(store=store, gateway=live_gateway, telemetry=telemetry, settings=settings)
    mocked_res = await mocked_rag.search(AiSearchRequest(query="Room in Sector 44 Gurugram", city="Gurugram"), actor)
    assert mocked_res.fallback_used is False
    assert mocked_res.model == "gemini-2.5-flash"
    # Hallucinated chunk ID must NOT appear in citations; verified retrieved chunks are substituted safely.
    assert all(c.chunk_id != "non-existent-fake-chunk-id" for c in mocked_res.citations)
    assert "p-1" in mocked_res.matched_property_ids


@pytest.mark.asyncio
async def test_listing_intelligence_extracts_fields_blocks_ssrf_and_creates_hitl_proposal() -> None:
    settings = Settings(APP_ENV="test", DATABASE_URL=None, GEMINI_API_KEY=None)
    store = VectorStore(None)
    gateway = GeminiGateway(settings)
    telemetry = AiTelemetryRecorder(settings, store=store)
    svc = ListingIntelligenceService(store=store, gateway=gateway, telemetry=telemetry, settings=settings)

    actor = TrustedActor(actor_id="00000000-0000-0000-0000-000000000010", actor_role="owner", request_id="req-list-1")
    res = await svc.analyze(
        AiListingAnalyzeRequest(
            rawNotes="Fully furnished private room in Sector 43 Gurugram, rent 18.5k monthly, deposit 20000, WiFi AC washing machine. Call 9876543210.",
            imageUrls=[
                "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800",
                "http://127.0.0.1/private.png",
            ],
            cityHint="Gurugram",
        ),
        actor,
    )
    assert res.status == "pending_approval"
    assert res.proposal_id is not None
    assert res.extracted.rent_amount == 18500.0
    assert res.extracted.deposit_amount == 20000.0
    assert "High-Speed WiFi" in res.extracted.amenities
    assert len(res.extracted.suggested_photo_tags) == 1
    assert any("Blocked unsafe image URL" in w for w in res.extracted.compliance_warnings)
    assert "9876543210" not in (res.extracted.description or "")
