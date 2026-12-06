import type {
  FurnishingStatus,
  MealsOffered,
  PropertyCategory,
  PropertyType,
  RoomType,
  TicketPriority,
  TicketStatus,
} from './enums';

export type AiCitationSourceType = 'property_listing' | 'faq_policy' | 'safety_guideline';

export interface AiCitation {
  chunkId: string;
  sourceType: AiCitationSourceType;
  sourceId: string;
  title: string;
  snippet: string;
  city?: string | null;
  locality?: string | null;
  rentAmount?: number | null;
  score: number;
}

export interface AiSearchRequest {
  query: string;
  city?: string;
  locality?: string;
  category?: PropertyCategory;
  roomType?: RoomType;
  maxRent?: number;
  mealsOffered?: MealsOffered;
  includePolicies?: boolean;
  topK?: number;
}

export interface AiSearchResponse {
  answer: string;
  grounded: boolean;
  confidenceScore: number;
  citations: AiCitation[];
  matchedPropertyIds: string[];
  model: string;
  fallbackUsed: boolean;
  injectionBlocked: boolean;
  latencyMs: number;
  retrievalMs: number;
  generationMs: number;
  estimatedCostUsd: number;
  traceId?: string | null;
}

export interface AiListingAnalyzeRequest {
  propertyId?: string;
  rawNotes: string;
  imageUrls?: string[];
  cityHint?: string;
  localityHint?: string;
}

export interface AiListingDraftPayload {
  title?: string;
  description?: string;
  category?: PropertyCategory;
  propertyType?: PropertyType;
  roomType?: RoomType;
  furnishing?: FurnishingStatus;
  locality?: string;
  city?: string;
  rentAmount?: number;
  depositAmount?: number;
  maintenanceCharge?: number;
  amenities?: string[];
  houseRules?: string[];
  mealsOffered?: MealsOffered;
  suggestedPhotoTags?: Array<{ imageUrl: string; roomTag: string; summary: string }>;
  complianceWarnings: string[];
}

export interface AiListingAnalyzeResponse {
  proposalId?: string | null;
  status: 'pending_approval' | 'preview_only';
  extracted: AiListingDraftPayload;
  diffSummary: string;
  confidenceScore: number;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  estimatedCostUsd: number;
}

export interface AiApprovalDecisionRequest {
  decision: 'approve' | 'reject';
  reviewNote?: string;
  editedReply?: string;
  editedUpdates?: Partial<AiListingDraftPayload>;
}

export interface AiApprovalDecisionResponse {
  proposalId: string;
  status: 'approved' | 'rejected' | 'executed';
  appliedEntityType: string;
  appliedEntityId?: string | null;
  message: string;
}

export interface AiSupportCopilotResponse {
  proposalId: string;
  threadId: string;
  ticketId: string;
  status: 'pending_approval' | 'rejected';
  classification: string;
  recommendedPriority: TicketPriority;
  recommendedStatus: TicketStatus;
  summary: string;
  riskFlags: string[];
  draftReply: string;
  requiresEscalation: boolean;
  citations: AiCitation[];
  confidenceScore: number;
  model: string;
  fallbackUsed: boolean;
  injectionBlocked: boolean;
  latencyMs: number;
  estimatedCostUsd: number;
  traceId?: string | null;
}

export interface AiMetricsOverviewResponse {
  totalRequests24h: number;
  totalEstimatedCostUsd: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  fallbackRate: number;
  injectionBlockedCount: number;
  pendingApprovalCount: number;
  byFeature: Array<{
    feature: string;
    requests: number;
    avgLatencyMs: number;
    costUsd: number;
  }>;
}
