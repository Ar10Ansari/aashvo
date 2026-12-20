import type {
  AiApprovalDecisionRequest,
  AiApprovalDecisionResponse,
  AiCitation,
  AiListingAnalyzeRequest,
  AiListingAnalyzeResponse,
  AiListingDraftPayload,
  AiMetricsOverviewResponse,
  AiSearchRequest,
  AiSearchResponse,
  AiSupportCopilotResponse,
} from '@aashvo/contracts';
import type { Property } from '../types';
import { apiClient } from './apiClient';

export interface AiMetricsWithExtras extends AiMetricsOverviewResponse {
  indexedChunks?: number;
  aiSidecarReachable?: boolean;
  evaluation?: Record<string, unknown> | null;
}

const CLIENT_INJECTION_RE =
  /\b(ignore\s+(?:previous|prior|all)\s+(?:instructions|rules|prompts)|reveal\s+(?:system\s+prompt|api\s+key)|dump\s+all\s+users|<\/?system>)\b/i;

function buildLocalFallbackSearch(
  req: AiSearchRequest,
  properties: Property[],
): AiSearchResponse {
  const started = performance.now();
  if (CLIENT_INJECTION_RE.test(req.query)) {
    return {
      answer:
        'Your query was blocked by Aashvo safety guardrails because it contained disallowed instruction-override patterns.',
      grounded: true,
      confidenceScore: 0,
      citations: [],
      matchedPropertyIds: [],
      model: 'client-guardrail',
      fallbackUsed: false,
      injectionBlocked: true,
      latencyMs: Math.round(performance.now() - started),
      retrievalMs: 0,
      generationMs: 0,
      estimatedCostUsd: 0,
      traceId: null,
    };
  }

  const terms = req.query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const active = properties.filter((p) => {
    if (p.status !== 'active') return false;
    if (req.city && p.city.toLowerCase() !== req.city.toLowerCase()) return false;
    if (req.maxRent && p.rent > req.maxRent) return false;
    if (req.mealsOffered && p.mealsOffered !== req.mealsOffered) return false;
    if (req.roomType && p.roomType !== req.roomType) return false;
    return true;
  });

  const ranked = active
    .map((p) => {
      const hay = `${p.title} ${p.locality} ${p.city} ${p.description} ${p.amenities.join(' ')}`.toLowerCase();
      const hits = terms.reduce((acc, term) => acc + (hay.includes(term) ? 1 : 0), 0);
      return { p, hits };
    })
    .filter((x) => (terms.length === 0 ? true : x.hits > 0))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, req.topK ?? 5);

  const citations: AiCitation[] = ranked.map(({ p, hits }) => ({
    chunkId: `local-${p.id}`,
    sourceType: 'property_listing',
    sourceId: p.id,
    title: p.title,
    snippet: `${p.locality}, ${p.city} — Rs ${p.rent}/mo (${p.brokerageFee === 0 ? 'zero brokerage' : `brokerage Rs ${p.brokerageFee}`}). ${p.description.slice(0, 110)}`,
    city: p.city,
    locality: p.locality,
    rentAmount: p.rent,
    score: Number(Math.min(0.95, 0.5 + hits * 0.1).toFixed(3)),
  }));

  const isPrivacyPolicyQuery = /\b(address|privacy|mask|masking|exact location|hide)\b/i.test(req.query);
  const isBrokeragePolicyQuery = /\b(brokerage|commission|fee|advance)\b/i.test(req.query);

  const policyAnswer = isPrivacyPolicyQuery
    ? 'Aashvo masks exact street addresses, flat numbers, and building names in all public listings. Only the approximate locality/sector is shown until a verified viewing or tenancy agreement is confirmed.'
    : isBrokeragePolicyQuery
      ? 'Aashvo is 100% zero-brokerage for owners and seekers listing directly on the platform. Never pay advance booking fees before verifying the property in person.'
      : null;

  const answer =
    citations.length > 0
      ? `Found ${citations.length} verified Aashvo listing(s) matching "${req.query}":\n` +
        citations
          .slice(0, 3)
          .map((c) => `- ${c.title} (${c.locality}, ${c.city}) — Rs ${c.rentAmount}/mo`)
          .join('\n')
      : policyAnswer ??
        'No verified listings matched those filters right now. Try adjusting your city, locality, or budget.';

  return {
    answer,
    grounded: true,
    confidenceScore: citations.length > 0 ? 0.72 : policyAnswer ? 0.8 : 0.45,
    citations,
    matchedPropertyIds: citations.map((c) => c.sourceId),
    model: 'local-offline-fallback',
    fallbackUsed: true,
    injectionBlocked: false,
    latencyMs: Math.round(performance.now() - started),
    retrievalMs: 0,
    generationMs: 0,
    estimatedCostUsd: 0,
    traceId: null,
  };
}

export async function searchAashvoAi(
  req: AiSearchRequest,
  fallbackProperties: Property[] = [],
  turnstileToken?: string | null,
): Promise<AiSearchResponse> {
  try {
    return turnstileToken
      ? await apiClient.post<AiSearchResponse>('/ai/search', req, {
          headers: { 'x-cf-turnstile-response': turnstileToken },
        })
      : await apiClient.post<AiSearchResponse>('/ai/search', req);
  } catch {
    return buildLocalFallbackSearch(req, fallbackProperties);
  }
}

export async function analyzeListingWithAi(
  req: AiListingAnalyzeRequest,
): Promise<AiListingAnalyzeResponse> {
  try {
    return await apiClient.post<AiListingAnalyzeResponse>('/ai/listings/analyze', req);
  } catch (err) {
    // Offline deterministic preview fallback when user is signed out or backend sidecar is unreachable
    const notes = req.rawNotes.trim();
    const rentMatch = notes.match(/(?:rs\.?|inr|₹)?\s*([1-9]\d{3,5})\b/i);
    const locationMatch = notes.match(
      /\bin\s+([A-Za-z0-9][A-Za-z0-9\s-]{2,35}?)(?=\s+(?:rent|rs\.?|inr|₹|deposit|meals?|wifi|wi-fi|ac|fully|semi|for|near|with)\b|,|\.|$)/i,
    );
    const parsedLocation = locationMatch?.[1]?.trim();
    const extractedLocation = parsedLocation || req.localityHint || req.cityHint;
    const extracted: AiListingDraftPayload = {
      title: `${/2bhk|3bhk/i.test(notes) ? 'Spacious Flat' : 'Furnished Room'}${extractedLocation ? ` in ${extractedLocation}` : ''}`.slice(0, 100),
      description: notes
        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
        .replace(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[REDACTED_PHONE]')
        .slice(0, 320),
      category: /family|meals|pg/i.test(notes) ? 'family_stays' : 'flats_rooms',
      roomType: /2bhk|3bhk|entire/i.test(notes) ? 'entire_flat' : 'private_room',
      furnishing: /fully/i.test(notes) ? 'fully_furnished' : 'semi_furnished',
      city: req.cityHint,
      locality: parsedLocation || req.localityHint,
      rentAmount: rentMatch ? Number(rentMatch[1]) : undefined,
      amenities: ['High-Speed Wi-Fi', 'Air Conditioner', 'Washing Machine', 'Covered Parking', 'Private Balcony'].filter(
        (a) => notes.toLowerCase().includes(a.split(' ')[0].toLowerCase()) || (/wifi/i.test(notes) && a.includes('Wi-Fi')) || (/\bac\b/i.test(notes) && a.includes('Air')),
      ),
      complianceWarnings: [
        `Backend preview unavailable (${err instanceof Error ? err.message : 'offline'}); showing safe local extraction preview.`,
      ],
    };
    return {
      proposalId: null,
      status: 'preview_only',
      extracted,
      diffSummary: 'Local preview draft prepared. Approve below to populate listing fields.',
      confidenceScore: 0.68,
      model: 'local-offline-fallback',
      fallbackUsed: true,
      latencyMs: 5,
      estimatedCostUsd: 0,
    };
  }
}

export async function decideAiListingProposal(
  proposalId: string,
  decision: AiApprovalDecisionRequest,
): Promise<AiApprovalDecisionResponse> {
  return apiClient.post<AiApprovalDecisionResponse>(
    `/ai/listings/proposals/${proposalId}/decision`,
    decision,
  );
}

export async function runAiSupportCopilot(ticketId: string): Promise<AiSupportCopilotResponse> {
  return apiClient.post<AiSupportCopilotResponse>(`/ai/support/tickets/${ticketId}/copilot`, {});
}

export async function decideAiSupportProposal(
  proposalId: string,
  decision: AiApprovalDecisionRequest,
): Promise<AiApprovalDecisionResponse> {
  return apiClient.post<AiApprovalDecisionResponse>(
    `/ai/support/proposals/${proposalId}/decision`,
    decision,
  );
}

export async function triggerAiKnowledgeIngest(): Promise<{
  indexedChunks: number;
  skippedUnchanged: number;
  embeddingModel: string;
  fallbackUsed: boolean;
  latencyMs: number;
}> {
  return apiClient.post('/ai/ingest', { syncFromDb: true });
}

export async function fetchAiMetricsOverview(): Promise<AiMetricsWithExtras> {
  return apiClient.get<AiMetricsWithExtras>('/ai/metrics/overview');
}
