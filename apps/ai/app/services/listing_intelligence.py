from __future__ import annotations

import re
import time
from typing import Literal

from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.security import TrustedActor, validate_safe_public_image_url
from app.db.vector_store import VectorStore
from app.llm.gemini_client import GeminiGateway
from app.observability.tracer import AiTelemetryRecorder
from app.schemas.ai_contracts import (
    AiListingAnalyzeRequest,
    AiListingAnalyzeResponse,
    AiListingDraftPayload,
    SuggestedPhotoTag,
)
from app.security.pii_scrubber import scrub_pii
from app.security.sanitizer import inspect_and_sanitize_input, wrap_untrusted_context


class _VisionRoomTag(BaseModel):
    room_tag: Literal["bedroom", "kitchen", "bathroom", "balcony", "living_room", "exterior", "workspace", "unclassified"]
    summary: str


_LISTING_SYSTEM_INSTRUCTION = """You are Aashvo's Listing Intelligence specialist.
Rules:
1. Extract structured accommodation attributes and write a clear, accurate, non-promotional Indian rental description strictly from the owner notes inside <owner_notes>.
2. Never invent amenities, zero-brokerage claims, or neighbourhood distances not stated in the notes.
3. Strip or flag any personal phone numbers, email addresses, or exact street/flat numbers inside <owner_notes> as complianceWarnings so public listings protect privacy.
4. Keep complianceWarnings actionable if brokerage fees, deposits, or house rules appear unclear."""

_RENT_RE = re.compile(r"(?i)(?:rs\.?|inr|₹)?\s*([1-9]\d{3,5})\s*(?:per\s*month|/\s*mo|pm|rent|monthly)?")
_RENT_K_RE = re.compile(r"(?i)\b([1-9]\d(?:\.\d)?)\s*k\s*(?:per\s*month|/\s*mo|pm|rent|monthly)?")
_DEPOSIT_RE = re.compile(r"(?i)deposit[^\d]{0,18}([1-9]\d{3,5})")

_AMENITY_KEYWORDS = {
    "wifi": "High-Speed WiFi",
    "ac": "Air Conditioning",
    "air condition": "Air Conditioning",
    "washing machine": "Washing Machine",
    "laundry": "Laundry Access",
    "fridge": "Refrigerator",
    "refrigerator": "Refrigerator",
    "kitchen": "Kitchen Access",
    "parking": "Parking",
    "power backup": "Power Backup",
    "inverter": "Power Backup",
    "lift": "Elevator",
    "gym": "Gym Access",
    "security": "24/7 Security",
    "cctv": "CCTV Security",
    "balcony": "Balcony",
}


def _heuristic_extract_listing(request: AiListingAnalyzeRequest, raw_cleaned: str) -> AiListingDraftPayload:
    lower = raw_cleaned.lower()

    category: Literal["flats_rooms", "family_stays"] = (
        "family_stays"
        if any(k in lower for k in ("family stay", "family lives", "paying guest", "pg", "home cooked", "home-cooked", "meals"))
        else "flats_rooms"
    )
    room_type: Literal["private_room", "shared_room", "entire_flat"] = (
        "entire_flat"
        if any(k in lower for k in ("1bhk", "2bhk", "3bhk", "entire flat", "full flat", "whole apartment"))
        else ("shared_room" if any(k in lower for k in ("shared", "twin sharing", "double sharing")) else "private_room")
    )
    furnishing: Literal["fully_furnished", "semi_furnished", "unfurnished"] = (
        "fully_furnished"
        if "fully furnished" in lower
        else ("unfurnished" if "unfurnished" in lower else "semi_furnished")
    )
    meals_offered: Literal["included", "optional_extra", "none"] = (
        "included"
        if any(k in lower for k in ("meals included", "breakfast and dinner included", "home-cooked meals included", "with meals"))
        else ("optional_extra" if "meals optional" in lower or "tiffin" in lower or "meals available" in lower else "none")
    )

    rent_amount: float | None = None
    k_match = _RENT_K_RE.search(raw_cleaned)
    if k_match:
        rent_amount = round(float(k_match.group(1)) * 1000.0, 2)
    else:
        r_match = _RENT_RE.search(raw_cleaned)
        if r_match:
            val = float(r_match.group(1))
            if 2000 <= val <= 300000:
                rent_amount = val

    deposit_amount: float | None = None
    d_match = _DEPOSIT_RE.search(raw_cleaned)
    if d_match:
        deposit_amount = float(d_match.group(1))

    amenities = list(
        dict.fromkeys(label for kw, label in _AMENITY_KEYWORDS.items() if kw in lower)
    )
    house_rules: list[str] = []
    if "no smoking" in lower or "non-smoking" in lower:
        house_rules.append("No smoking indoors")
    if "vegetarian" in lower or "veg only" in lower:
        house_rules.append("Vegetarian kitchen preferred")
    if "no pets" in lower:
        house_rules.append("Pets not permitted")
    if "quiet" in lower:
        house_rules.append("Quiet study/work hours respected")

    city = request.city_hint or ("Gurugram" if "gurugram" in lower or "gurgaon" in lower else ("Bengaluru" if "bengaluru" in lower or "bangalore" in lower else None))
    locality = request.locality_hint
    if not locality and "sector " in lower:
        sec_m = re.search(r"(?i)\bsector\s+[0-9]{1,3}[a-z]?\b", raw_cleaned)
        if sec_m:
            locality = sec_m.group(0).title()

    warnings: list[str] = []
    if "[REDACTED_PHONE]" in scrub_pii(raw_cleaned) or "[REDACTED_EMAIL]" in scrub_pii(raw_cleaned):
        warnings.append("Personal phone/email detected in notes and redacted from public listing copy.")
    if rent_amount is None:
        warnings.append("Monthly rent not explicitly specified; please confirm rent before publishing.")

    room_label = room_type.replace("_", " ").title()
    loc_label = ", ".join(p for p in [locality, city] if p) or "Verified Neighbourhood"
    title = f"{furnishing.replace('_', ' ').title()} {room_label} in {loc_label}"

    clean_notes = scrub_pii(raw_cleaned)
    desc = (
        f"Direct-listed {room_label.lower()} ({furnishing.replace('_', ' ')}) in {loc_label}. "
        f"Key highlights from host notes: {clean_notes[:320]}"
    )

    return AiListingDraftPayload(
        title=title[:110],
        description=desc,
        category=category,
        propertyType="apartment",
        roomType=room_type,
        furnishing=furnishing,
        locality=locality,
        city=city,
        rentAmount=rent_amount,
        depositAmount=deposit_amount,
        amenities=amenities,
        houseRules=house_rules,
        mealsOffered=meals_offered,
        complianceWarnings=warnings,
    )


def _summarize_diff(draft: AiListingDraftPayload) -> str:
    populated = []
    if draft.title:
        populated.append(f"title='{draft.title}'")
    if draft.rent_amount is not None:
        populated.append(f"rent=Rs {int(draft.rent_amount)}")
    if draft.room_type:
        populated.append(f"roomType={draft.room_type}")
    if draft.category:
        populated.append(f"category={draft.category}")
    if draft.amenities:
        populated.append(f"amenities={len(draft.amenities)}")
    if draft.suggested_photo_tags:
        populated.append(f"photoTags={len(draft.suggested_photo_tags)}")
    return "Proposed listing draft updates (" + ", ".join(populated or ["general overview"]) + "). Human approval required before applying."


class ListingIntelligenceService:
    """Extracts structured listing fields & safe image room tags with mandatory HITL review."""

    def __init__(
        self,
        *,
        store: VectorStore,
        gateway: GeminiGateway,
        telemetry: AiTelemetryRecorder,
        settings: Settings | None = None,
    ) -> None:
        self._store = store
        self._gateway = gateway
        self._telemetry = telemetry
        self._settings = settings or get_settings()

    async def analyze(
        self,
        request: AiListingAnalyzeRequest,
        actor: TrustedActor,
    ) -> AiListingAnalyzeResponse:
        started = time.perf_counter()

        async with self._telemetry.trace(
            request_id=actor.request_id,
            feature="listing_intelligence",
            user_id=actor.actor_id,
            input_payload={"propertyId": request.property_id, "imageCount": len(request.image_urls)},
        ) as trace:
            san = inspect_and_sanitize_input(
                request.raw_notes,
                max_length=self._settings.AI_MAX_INPUT_CHARS,
                max_lines=60,
            )
            if not san.safe:
                trace.injection_blocked = True
                trace.status = "blocked"
                trace.error_code = san.reason or "PROMPT_INJECTION_BLOCKED"
                empty_draft = AiListingDraftPayload(
                    complianceWarnings=[
                        "Raw listing notes blocked by AI safety filter due to instruction-override content."
                    ]
                )
                elapsed = int((time.perf_counter() - started) * 1000)
                trace.latency_ms = elapsed
                return AiListingAnalyzeResponse(
                    proposalId=None,
                    status="preview_only",
                    extracted=empty_draft,
                    diffSummary="No updates proposed (input blocked by safety filter).",
                    confidenceScore=0.0,
                    model="security-guardrail",
                    fallbackUsed=False,
                    latencyMs=elapsed,
                    estimatedCostUsd=0.0,
                )

            prompt_parts = [wrap_untrusted_context("owner_notes", san.cleaned_text)]
            if request.city_hint or request.locality_hint:
                prompt_parts.append(
                    f"<location_hint>city={request.city_hint or ''}, locality={request.locality_hint or ''}</location_hint>"
                )

            gen_res = await self._gateway.generate_structured(
                system_instruction=_LISTING_SYSTEM_INSTRUCTION,
                user_prompt="\n\n".join(prompt_parts),
                response_schema=AiListingDraftPayload,
                temperature=0.2,
            )
            total_cost = gen_res.estimated_cost_usd
            in_tokens = gen_res.input_tokens
            out_tokens = gen_res.output_tokens
            fallback_used = gen_res.fallback_used
            model_used = gen_res.model

            if gen_res.parsed is not None and not gen_res.fallback_used:
                draft = gen_res.parsed
                # Ensure PII scrubbing on generated text even if LLM echoed notes
                if draft.title:
                    draft.title = scrub_pii(draft.title)
                if draft.description:
                    draft.description = scrub_pii(draft.description)
                confidence = 0.87
            else:
                draft = _heuristic_extract_listing(request, san.cleaned_text)
                confidence = 0.72
                fallback_used = True
                model_used = "deterministic-fallback"

            photo_tags: list[SuggestedPhotoTag] = []
            for img_url in request.image_urls[:4]:
                try:
                    safe_url = validate_safe_public_image_url(
                        img_url,
                        allowed_hosts=self._settings.allowed_image_hosts,
                    )
                except ValueError as err:
                    draft.compliance_warnings.append(f"Blocked unsafe image URL: {err}")
                    continue

                vision_res = await self._gateway.analyze_image_url_structured(
                    image_url=safe_url,
                    prompt="Classify this accommodation photo (bedroom, kitchen, bathroom, balcony, living_room, exterior, workspace, unclassified) and provide a brief factual 1-sentence summary.",
                    response_schema=_VisionRoomTag,
                )
                total_cost += vision_res.estimated_cost_usd
                in_tokens += vision_res.input_tokens
                out_tokens += vision_res.output_tokens
                if vision_res.parsed is not None and not vision_res.fallback_used:
                    photo_tags.append(
                        SuggestedPhotoTag(
                            imageUrl=safe_url,
                            roomTag=vision_res.parsed.room_tag,
                            summary=scrub_pii(vision_res.parsed.summary),
                        )
                    )
                else:
                    fallback_used = True
                    photo_tags.append(
                        SuggestedPhotoTag(
                            imageUrl=safe_url,
                            roomTag="unclassified",
                            summary="Verified allowlisted photo URL queued for manual room tagging (vision model offline).",
                        )
                    )

            draft.suggested_photo_tags = photo_tags
            diff_summary = _summarize_diff(draft)

            proposal_id: str | None = None
            status_val: Literal["pending_approval", "preview_only"] = "preview_only"
            if actor.actor_id:
                proposal_id = await self._store.create_pending_action(
                    workflow_type="listing_ai_draft",
                    target_entity_type="property",
                    target_entity_id=request.property_id,
                    requested_by=actor.actor_id,
                    thread_id=None,
                    proposed_payload=draft.model_dump(by_alias=True),
                    diff_summary=diff_summary,
                    confidence_score=confidence,
                    citations=[],
                )
                status_val = "pending_approval"

            elapsed = int((time.perf_counter() - started) * 1000)
            trace.model = model_used
            trace.input_tokens = in_tokens
            trace.output_tokens = out_tokens
            trace.estimated_cost_usd = round(total_cost, 6)
            trace.latency_ms = elapsed
            trace.fallback_used = fallback_used
            trace.add_span("listing_extraction", {"proposalId": proposal_id, "imageCount": len(photo_tags)})

            return AiListingAnalyzeResponse(
                proposalId=proposal_id,
                status=status_val,
                extracted=draft,
                diffSummary=diff_summary,
                confidenceScore=confidence,
                model=model_used,
                fallbackUsed=fallback_used,
                latencyMs=elapsed,
                estimatedCostUsd=round(total_cost, 6),
            )
