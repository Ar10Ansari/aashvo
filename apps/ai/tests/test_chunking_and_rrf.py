from __future__ import annotations

import pytest

from app.core.config import Settings
from app.db.vector_store import SearchFilters, VectorStore
from app.llm.gemini_client import GeminiGateway
from app.schemas.ai_contracts import IngestFaqInput, IngestPropertyInput, IngestRequest
from app.services.chunking import build_property_chunk
from app.services.ingestion_service import DEFAULT_AASHVO_POLICIES, IngestionService


def test_property_chunk_masks_pii_and_computes_hash() -> None:
    prop = IngestPropertyInput(
        id="prop-chunk-1",
        title="Sunny Room in DLF Phase 2",
        description="Quiet builder floor. Owner contact 9876543210 owner@example.com.",
        locality="DLF Phase 2",
        city="Gurugram",
        rentAmount=17500,
        amenities=["WiFi", "AC"],
    )
    chunk = build_property_chunk(prop)
    assert "9876543210" not in chunk.content
    assert "owner@example.com" not in chunk.content
    assert "[REDACTED_PHONE]" in chunk.content
    assert len(chunk.content_hash) == 64


@pytest.mark.asyncio
async def test_ingestion_idempotency_skips_unchanged_and_hybrid_search_filters() -> None:
    settings = Settings(APP_ENV="test", DATABASE_URL=None, GEMINI_API_KEY=None)
    store = VectorStore(None)
    gateway = GeminiGateway(settings)
    svc = IngestionService(store=store, gateway=gateway)

    props = [
        IngestPropertyInput(
            id="p-ggn",
            title="Private Room CyberHub Gurugram",
            description="Walkable to DLF CyberHub, zero brokerage, WiFi and AC.",
            locality="DLF Phase 2",
            city="Gurugram",
            roomType="private_room",
            rentAmount=16500,
            mealsOffered="none",
        ),
        IngestPropertyInput(
            id="p-blr",
            title="Family Stay Indiranagar with Meals",
            description="Warm family living on site, home-cooked vegetarian meals included.",
            category="family_stays",
            locality="Indiranagar",
            city="Bengaluru",
            roomType="private_room",
            rentAmount=21000,
            familyLivesOnProperty=True,
            mealsOffered="included",
        ),
    ]
    req = IngestRequest(
        properties=props,
        faqs=[
            *DEFAULT_AASHVO_POLICIES,
            IngestFaqInput(
                id="faq-custom",
                sourceType="faq_policy",
                category="deposits",
                title="Deposit Transparency",
                content="Security deposits on Aashvo are clearly itemized before move-in.",
            ),
        ],
    )

    first = await svc.ingest(req)
    assert first.indexed_chunks > 0
    assert first.skipped_unchanged == 0
    assert first.fallback_used is True

    second = await svc.ingest(req)
    assert second.indexed_chunks == 0
    assert second.skipped_unchanged == first.indexed_chunks

    q_vec = (await gateway.embed_texts(["private room Gurugram under 18000"], task_type="RETRIEVAL_QUERY")).vectors[0]
    hits = await store.hybrid_search(
        query_text="private room Gurugram",
        query_embedding=q_vec,
        filters=SearchFilters(city="Gurugram", max_rent=18000, include_policies=False),
        top_k=5,
    )
    assert [h.source_id for h in hits] == ["p-ggn"]
