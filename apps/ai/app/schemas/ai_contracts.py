from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CamelModel(BaseModel):
    """Base Pydantic V2 contract accepting snake_case & camelCase aliases cleanly."""

    model_config = ConfigDict(populate_by_name=True, extra="forbid")


class AiCitation(CamelModel):
    chunk_id: str = Field(alias="chunkId")
    source_type: Literal["property_listing", "faq_policy", "safety_guideline"] = Field(alias="sourceType")
    source_id: str = Field(alias="sourceId")
    title: str
    snippet: str
    city: str | None = None
    locality: str | None = None
    rent_amount: float | None = Field(default=None, alias="rentAmount")
    score: float


class AiSearchRequest(CamelModel):
    query: str = Field(min_length=2, max_length=500)
    city: str | None = Field(default=None, max_length=80)
    locality: str | None = Field(default=None, max_length=120)
    category: Literal["flats_rooms", "family_stays"] | None = None
    room_type: Literal["private_room", "shared_room", "entire_flat"] | None = Field(default=None, alias="roomType")
    max_rent: float | None = Field(default=None, gt=0, le=500000, alias="maxRent")
    meals_offered: Literal["included", "optional_extra", "none"] | None = Field(default=None, alias="mealsOffered")
    include_policies: bool = Field(default=True, alias="includePolicies")
    top_k: int = Field(default=5, ge=1, le=12, alias="topK")


class AiSearchResponse(CamelModel):
    answer: str
    grounded: bool
    confidence_score: float = Field(alias="confidenceScore")
    citations: list[AiCitation]
    matched_property_ids: list[str] = Field(alias="matchedPropertyIds")
    model: str
    fallback_used: bool = Field(alias="fallbackUsed")
    injection_blocked: bool = Field(alias="injectionBlocked")
    latency_ms: int = Field(alias="latencyMs")
    retrieval_ms: int = Field(alias="retrievalMs")
    generation_ms: int = Field(alias="generationMs")
    estimated_cost_usd: float = Field(alias="estimatedCostUsd")
    trace_id: str | None = Field(default=None, alias="traceId")


class IngestPropertyInput(CamelModel):
    id: str
    title: str
    description: str
    category: str = "flats_rooms"
    property_type: str = Field(default="apartment", alias="propertyType")
    room_type: str = Field(default="private_room", alias="roomType")
    furnishing: str = "fully_furnished"
    locality: str
    city: str
    state: str = "Haryana"
    rent_amount: float = Field(alias="rentAmount")
    deposit_amount: float = Field(default=0, alias="depositAmount")
    maintenance_charge: float = Field(default=0, alias="maintenanceCharge")
    brokerage_fee: float = Field(default=0, alias="brokerageFee")
    provider_type: str = Field(default="owner", alias="providerType")
    gender_preference: str = Field(default="any", alias="genderPreference")
    amenities: list[str] = Field(default_factory=list)
    house_rules: list[str] = Field(default_factory=list, alias="houseRules")
    family_lives_on_property: bool = Field(default=False, alias="familyLivesOnProperty")
    meals_offered: str = Field(default="none", alias="mealsOffered")


class IngestFaqInput(CamelModel):
    id: str
    source_type: Literal["faq_policy", "safety_guideline"] = Field(default="faq_policy", alias="sourceType")
    category: str
    title: str
    content: str


class IngestRequest(CamelModel):
    properties: list[IngestPropertyInput] = Field(default_factory=list)
    faqs: list[IngestFaqInput] = Field(default_factory=list)
    sync_from_db: bool = Field(default=False, alias="syncFromDb")


class IngestResponse(CamelModel):
    indexed_chunks: int = Field(alias="indexedChunks")
    skipped_unchanged: int = Field(alias="skippedUnchanged")
    embedding_model: str = Field(alias="embeddingModel")
    fallback_used: bool = Field(alias="fallbackUsed")
    latency_ms: int = Field(alias="latencyMs")


class SuggestedPhotoTag(CamelModel):
    image_url: str = Field(alias="imageUrl")
    room_tag: str = Field(alias="roomTag")
    summary: str


class AiListingDraftPayload(CamelModel):
    title: str | None = None
    description: str | None = None
    category: Literal["flats_rooms", "family_stays"] | None = None
    property_type: Literal["apartment", "builder_floor", "villa", "gated_society"] | None = Field(
        default=None, alias="propertyType"
    )
    room_type: Literal["private_room", "shared_room", "entire_flat"] | None = Field(default=None, alias="roomType")
    furnishing: Literal["fully_furnished", "semi_furnished", "unfurnished"] | None = None
    locality: str | None = None
    city: str | None = None
    rent_amount: float | None = Field(default=None, alias="rentAmount")
    deposit_amount: float | None = Field(default=None, alias="depositAmount")
    maintenance_charge: float | None = Field(default=None, alias="maintenanceCharge")
    amenities: list[str] = Field(default_factory=list)
    house_rules: list[str] = Field(default_factory=list, alias="houseRules")
    meals_offered: Literal["included", "optional_extra", "none"] | None = Field(default=None, alias="mealsOffered")
    suggested_photo_tags: list[SuggestedPhotoTag] = Field(default_factory=list, alias="suggestedPhotoTags")
    compliance_warnings: list[str] = Field(default_factory=list, alias="complianceWarnings")


class AiListingAnalyzeRequest(CamelModel):
    property_id: str | None = Field(default=None, alias="propertyId")
    raw_notes: str = Field(min_length=10, max_length=4000, alias="rawNotes")
    image_urls: list[str] = Field(default_factory=list, max_length=4, alias="imageUrls")
    city_hint: str | None = Field(default=None, max_length=80, alias="cityHint")
    locality_hint: str | None = Field(default=None, max_length=120, alias="localityHint")


class AiListingAnalyzeResponse(CamelModel):
    proposal_id: str | None = Field(default=None, alias="proposalId")
    status: Literal["pending_approval", "preview_only"]
    extracted: AiListingDraftPayload
    diff_summary: str = Field(alias="diffSummary")
    confidence_score: float = Field(alias="confidenceScore")
    model: str
    fallback_used: bool = Field(alias="fallbackUsed")
    latency_ms: int = Field(alias="latencyMs")
    estimated_cost_usd: float = Field(alias="estimatedCostUsd")


class SupportCopilotRequest(CamelModel):
    ticket_id: str = Field(alias="ticketId")
    ticket_number: str = Field(alias="ticketNumber")
    category: str
    subject: str = Field(max_length=240)
    description: str = Field(max_length=4000)
    reference_listing_id: str | None = Field(default=None, alias="referenceListingId")
    recent_messages: list[str] = Field(default_factory=list, alias="recentMessages")


class SupportCopilotResponse(CamelModel):
    proposal_id: str = Field(alias="proposalId")
    thread_id: str = Field(alias="threadId")
    ticket_id: str = Field(alias="ticketId")
    status: Literal["pending_approval", "rejected"]
    classification: str
    recommended_priority: Literal["low", "medium", "high", "urgent"] = Field(alias="recommendedPriority")
    recommended_status: Literal["open", "in_review", "awaiting_user", "resolved", "closed"] = Field(
        alias="recommendedStatus"
    )
    summary: str
    risk_flags: list[str] = Field(default_factory=list, alias="riskFlags")
    draft_reply: str = Field(alias="draftReply")
    requires_escalation: bool = Field(alias="requiresEscalation")
    citations: list[AiCitation] = Field(default_factory=list)
    confidence_score: float = Field(alias="confidenceScore")
    model: str
    fallback_used: bool = Field(alias="fallbackUsed")
    injection_blocked: bool = Field(alias="injectionBlocked")
    latency_ms: int = Field(alias="latencyMs")
    estimated_cost_usd: float = Field(alias="estimatedCostUsd")
    trace_id: str | None = Field(default=None, alias="traceId")
