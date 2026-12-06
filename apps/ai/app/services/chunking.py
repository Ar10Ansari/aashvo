from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any

from app.schemas.ai_contracts import IngestFaqInput, IngestPropertyInput
from app.security.pii_scrubber import scrub_pii


@dataclass(frozen=True)
class ChunkCandidate:
    source_type: str
    source_id: str
    chunk_index: int
    title: str
    content: str
    metadata: dict[str, Any]
    content_hash: str


def compute_content_hash(text: str, metadata: dict[str, Any]) -> str:
    payload = f"{text}|{sorted(metadata.items())}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def build_property_chunk(prop: IngestPropertyInput) -> ChunkCandidate:
    """Serializes ONLY safe public listing fields (never exact street addresses, phones, or emails)."""
    safe_desc = scrub_pii(prop.description).strip()
    safe_title = scrub_pii(prop.title).strip()
    amenities_str = ", ".join(prop.amenities[:15]) if prop.amenities else "Standard essentials"
    rules_str = ", ".join(prop.house_rules[:10]) if prop.house_rules else "Standard house norms"
    brokerage_note = "Zero brokerage (Rs 0 direct)" if prop.brokerage_fee == 0 else f"Rs {int(prop.brokerage_fee)} brokerage"

    content = (
        f"Listing: {safe_title}. "
        f"Location: {prop.locality}, {prop.city}, {prop.state}. "
        f"Category: {prop.category}, Type: {prop.property_type}, Room: {prop.room_type}, Furnishing: {prop.furnishing}. "
        f"Monthly Rent: Rs {int(prop.rent_amount)}, Deposit: Rs {int(prop.deposit_amount)}, "
        f"Maintenance: Rs {int(prop.maintenance_charge)}, {brokerage_note}. "
        f"Provider: {prop.provider_type}, Gender preference: {prop.gender_preference}, "
        f"Family lives on property: {'yes' if prop.family_lives_on_property else 'no'}, "
        f"Meals offered: {prop.meals_offered}. "
        f"Amenities: {amenities_str}. "
        f"House rules: {rules_str}. "
        f"Overview: {safe_desc}"
    )

    metadata: dict[str, Any] = {
        "city": prop.city,
        "locality": prop.locality,
        "category": prop.category,
        "roomType": prop.room_type,
        "furnishing": prop.furnishing,
        "rentAmount": float(prop.rent_amount),
        "brokerageFee": float(prop.brokerage_fee),
        "genderPreference": prop.gender_preference,
        "familyLivesOnProperty": prop.family_lives_on_property,
        "mealsOffered": prop.meals_offered,
        "providerType": prop.provider_type,
    }
    return ChunkCandidate(
        source_type="property_listing",
        source_id=prop.id,
        chunk_index=0,
        title=safe_title,
        content=content,
        metadata=metadata,
        content_hash=compute_content_hash(content, metadata),
    )


def split_text_with_overlap(text: str, max_chars: int = 750, overlap: int = 120) -> list[str]:
    clean = " ".join(scrub_pii(text).split())
    if len(clean) <= max_chars:
        return [clean] if clean else []

    chunks: list[str] = []
    start = 0
    while start < len(clean):
        end = min(len(clean), start + max_chars)
        if end < len(clean):
            split_at = clean.rfind(". ", start + int(max_chars * 0.55), end)
            if split_at != -1:
                end = split_at + 1
        part = clean[start:end].strip()
        if part:
            chunks.append(part)
        if end >= len(clean):
            break
        start = max(end - overlap, start + 1)
    return chunks


def build_faq_chunks(faq: IngestFaqInput) -> list[ChunkCandidate]:
    parts = split_text_with_overlap(faq.content)
    safe_title = scrub_pii(faq.title).strip()
    candidates: list[ChunkCandidate] = []
    for idx, part in enumerate(parts):
        content = f"{safe_title} ({faq.category}): {part}"
        metadata: dict[str, Any] = {
            "category": faq.category,
            "sourceType": faq.source_type,
        }
        candidates.append(
            ChunkCandidate(
                source_type=faq.source_type,
                source_id=faq.id,
                chunk_index=idx,
                title=safe_title,
                content=content,
                metadata=metadata,
                content_hash=compute_content_hash(content, metadata),
            )
        )
    return candidates
