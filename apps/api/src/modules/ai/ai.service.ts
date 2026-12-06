import type {
  AiApprovalDecisionResponse,
  AiCitation,
  AiListingAnalyzeResponse,
  AiListingDraftPayload,
  AiMetricsOverviewResponse,
  AiSearchResponse,
  AiSupportCopilotResponse,
  FurnishingStatus,
  MealsOffered,
  PropertyCategory,
  PropertyType,
  RoomType,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '@aashvo/contracts';
import { ERROR_CODES } from '@aashvo/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { maskPublicAddress } from '../../common/utils/privacy-mask.util';
import type { AppConfig } from '../../infrastructure/config/env.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import type { UpdatePropertyDto } from '../properties/dto/property.dto';
import { PropertiesService } from '../properties/properties.service';
import { SupportService } from '../support/support.service';
import type { AuthenticatedUser } from '../users/users.types';
import type {
  AiApprovalDecisionDto,
  AiIngestDto,
  AiListingAnalyzeDto,
  AiSearchDto,
} from './dto/ai.dto';

const INJECTION_GUARD_RE =
  /\b(ignore\s+(?:previous|prior|all)\s+(?:instructions|rules|prompts)|reveal\s+(?:system\s+prompt|api\s+key)|dump\s+all\s+users|<\/?system>)\b/i;

function scrubPiiText(text: string): string {
  return text
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/(?<![A-Za-z0-9_])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[REDACTED_PHONE]');
}

interface CallMeta {
  ipAddress?: string | null;
  requestId?: string | null;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
    private readonly propertiesService: PropertiesService,
    private readonly supportService: SupportService,
    private readonly audit: AuditService,
  ) {}

  private get aiServiceUrl(): string | null {
    const raw = this.config.get('AI_SERVICE_URL', { infer: true });
    return raw ? raw.replace(/\/+$/, '') : null;
  }

  private get internalSecret(): string {
    return (
      this.config.get('AI_INTERNAL_SHARED_SECRET', { infer: true }) ||
      'dev_internal_shared_secret_change_in_staging_and_prod_32c'
    );
  }

  private async callAiService<TResponse>(
    path: string,
    method: 'GET' | 'POST',
    body: unknown,
    actor: { id: string | null; role: string },
    requestId?: string | null,
  ): Promise<TResponse | null> {
    const baseUrl = this.aiServiceUrl;
    if (!baseUrl) {
      return null;
    }

    const reqId = requestId || `ai-gw-${Date.now()}`;
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Service-Token': this.internalSecret,
          'X-Aashvo-Actor-Role': actor.role,
          'X-Request-ID': reqId,
          ...(actor.id ? { 'X-Aashvo-Actor-Id': actor.id } : {}),
        },
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        this.logger.warn(`AI sidecar ${path} responded ${response.status}: ${text.slice(0, 180)}`);
        return null;
      }

      return (await response.json()) as TResponse;
    } catch (err) {
      this.logger.warn(
        `AI sidecar ${path} unavailable (${err instanceof Error ? err.message : 'network error'}); using Postgres fallback.`,
      );
      return null;
    }
  }

  private async recordFallbackTelemetry(params: {
    requestId: string;
    feature: string;
    model: string;
    userId: string | null;
    latencyMs: number;
    fallbackUsed: boolean;
    injectionBlocked: boolean;
    status: string;
  }): Promise<void> {
    try {
      await this.prisma.aiTelemetryLog.create({
        data: {
          requestId: params.requestId.slice(0, 64),
          feature: params.feature,
          model: params.model,
          userId: params.userId,
          latencyMs: Math.max(0, Math.round(params.latencyMs)),
          fallbackUsed: params.fallbackUsed,
          injectionBlocked: params.injectionBlocked,
          status: params.status,
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to write ai_telemetry_logs fallback entry: ${(err as Error).message}`);
    }
  }

  async search(
    dto: AiSearchDto,
    user: AuthenticatedUser | null,
    meta?: CallMeta,
  ): Promise<AiSearchResponse> {
    const startedAt = Date.now();
    const requestId = meta?.requestId || `req-search-${startedAt}`;

    if (INJECTION_GUARD_RE.test(dto.query)) {
      const latencyMs = Date.now() - startedAt;
      await this.recordFallbackTelemetry({
        requestId,
        feature: 'rag_search',
        model: 'gateway-guardrail',
        userId: user?.id ?? null,
        latencyMs,
        fallbackUsed: false,
        injectionBlocked: true,
        status: 'blocked',
      });
      return {
        answer:
          'Your query was blocked by Aashvo safety guardrails because it contained disallowed instruction-override patterns.',
        grounded: true,
        confidenceScore: 0,
        citations: [],
        matchedPropertyIds: [],
        model: 'gateway-guardrail',
        fallbackUsed: false,
        injectionBlocked: true,
        latencyMs,
        retrievalMs: 0,
        generationMs: 0,
        estimatedCostUsd: 0,
        traceId: null,
      };
    }

    const upstream = await this.callAiService<AiSearchResponse>(
      '/internal/v1/search',
      'POST',
      dto,
      { id: user?.id ?? null, role: user?.role ?? 'anonymous' },
      requestId,
    );
    if (upstream) {
      return upstream;
    }

    // Safe PostgreSQL grounded keyword fallback (never leaks unmasked addressShort or owner phone).
    const terms = dto.query
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .slice(0, 4);

    const where: Prisma.PropertyWhereInput = {
      status: 'active',
      ...(dto.city ? { city: { equals: dto.city, mode: 'insensitive' } } : {}),
      ...(dto.locality ? { locality: { contains: dto.locality, mode: 'insensitive' } } : {}),
      ...(dto.category ? { category: dto.category } : {}),
      ...(dto.roomType ? { roomType: dto.roomType } : {}),
      ...(dto.maxRent !== undefined ? { rentAmount: { lte: dto.maxRent } } : {}),
      ...(dto.mealsOffered ? { mealsOffered: dto.mealsOffered } : {}),
      ...(terms.length > 0
        ? {
            OR: terms.flatMap((term) => [
              { title: { contains: term, mode: 'insensitive' } },
              { description: { contains: term, mode: 'insensitive' } },
              { locality: { contains: term, mode: 'insensitive' } },
              { city: { contains: term, mode: 'insensitive' } },
            ]),
          }
        : {}),
    };

    const rows = await this.prisma.property.findMany({
      where,
      take: dto.topK ?? 5,
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
    });

    const citations: AiCitation[] = rows.map((prop, index) => {
      const safeArea = maskPublicAddress(prop.addressShort, prop.locality, prop.city);
      const cleanSnippet = scrubPiiText(
        `${safeArea}. Rent Rs ${Number(prop.rentAmount)}/mo, Brokerage Rs ${Number(prop.brokerageFee)}. ${prop.description}`,
      ).slice(0, 210);
      return {
        chunkId: `pg-${prop.id}`,
        sourceType: 'property_listing',
        sourceId: prop.id,
        title: scrubPiiText(prop.title),
        snippet: cleanSnippet,
        city: prop.city,
        locality: prop.locality,
        rentAmount: Number(prop.rentAmount),
        score: Number(Math.max(0.4, 0.9 - index * 0.08).toFixed(3)),
      };
    });

    const answer =
      citations.length > 0
        ? `Matched ${citations.length} verified active Aashvo listing(s) via PostgreSQL keyword search:\n` +
          citations
            .slice(0, 3)
            .map(
              (c) =>
                `- ${c.title} (${c.locality ?? ''}, ${c.city ?? ''}) — Rs ${c.rentAmount ?? 0}/mo`,
            )
            .join('\n')
        : 'No active verified Aashvo listings matched those filters right now. Try adjusting your city, room type, or rent budget.';

    const latencyMs = Date.now() - startedAt;
    await this.recordFallbackTelemetry({
      requestId,
      feature: 'rag_search',
      model: 'postgres-keyword-fallback',
      userId: user?.id ?? null,
      latencyMs,
      fallbackUsed: true,
      injectionBlocked: false,
      status: 'ok',
    });

    return {
      answer,
      grounded: true,
      confidenceScore: citations.length > 0 ? 0.72 : 0.95,
      citations,
      matchedPropertyIds: citations.map((c) => c.sourceId),
      model: 'postgres-keyword-fallback',
      fallbackUsed: true,
      injectionBlocked: false,
      latencyMs,
      retrievalMs: latencyMs,
      generationMs: 0,
      estimatedCostUsd: 0,
      traceId: null,
    };
  }

  async ingest(
    dto: AiIngestDto,
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<{
    indexedChunks: number;
    skippedUnchanged: number;
    embeddingModel: string;
    fallbackUsed: boolean;
    latencyMs: number;
  }> {
    const startedAt = Date.now();
    const requestId = meta?.requestId || `req-ingest-${startedAt}`;

    let propertiesPayload = dto.properties ?? [];
    if ((dto.syncFromDb ?? true) && propertiesPayload.length === 0) {
      const dbProps = await this.prisma.property.findMany({
        where: { status: 'active' },
        take: 150,
        orderBy: { updatedAt: 'desc' },
      });
      propertiesPayload = dbProps.map((p) => ({
        id: p.id,
        title: scrubPiiText(p.title),
        description: scrubPiiText(p.description),
        category: p.category,
        propertyType: p.propertyType,
        roomType: p.roomType,
        furnishing: p.furnishing,
        locality: p.locality,
        city: p.city,
        state: p.state,
        rentAmount: Number(p.rentAmount),
        depositAmount: Number(p.depositAmount),
        maintenanceCharge: Number(p.maintenanceCharge),
        brokerageFee: Number(p.brokerageFee),
        providerType: p.providerType,
        genderPreference: p.genderPreference,
        amenities: p.amenities,
        houseRules: p.houseRules,
        familyLivesOnProperty: p.familyLivesOnProperty,
        mealsOffered: p.mealsOffered,
      }));
    }

    const upstream = await this.callAiService<{
      indexedChunks: number;
      skippedUnchanged: number;
      embeddingModel: string;
      fallbackUsed: boolean;
      latencyMs: number;
    }>(
      '/internal/v1/ingest',
      'POST',
      {
        syncFromDb: dto.syncFromDb ?? true,
        properties: propertiesPayload,
        faqs: dto.faqs ?? [],
      },
      { id: user.id, role: user.role },
      requestId,
    );

    if (upstream) {
      await this.audit.record({
        actorId: user.id,
        actorRole: user.role,
        eventType: 'ai.knowledge_ingested',
        entityType: 'ai_document_chunk',
        outcome: 'success',
        ipAddress: meta?.ipAddress,
        requestId,
        metadata: {
          indexedChunks: upstream.indexedChunks,
          skippedUnchanged: upstream.skippedUnchanged,
          embeddingModel: upstream.embeddingModel,
        },
      });
      return upstream;
    }

    return {
      indexedChunks: 0,
      skippedUnchanged: 0,
      embeddingModel: 'ai-sidecar-unavailable',
      fallbackUsed: true,
      latencyMs: Date.now() - startedAt,
    };
  }

  async analyzeListing(
    dto: AiListingAnalyzeDto,
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<AiListingAnalyzeResponse> {
    const startedAt = Date.now();
    const requestId = meta?.requestId || `req-listing-ai-${startedAt}`;

    if (dto.propertyId) {
      const existing = await this.prisma.property.findUnique({
        where: { id: dto.propertyId },
        select: { id: true, ownerId: true },
      });
      if (!existing) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: 'Property listing not found.',
        });
      }
      if (existing.ownerId !== user.id && user.role !== 'admin') {
        throw new ForbiddenException({
          code: ERROR_CODES.FORBIDDEN,
          message: 'You are not authorized to analyze or propose AI edits for this listing.',
        });
      }
    }

    const upstream = await this.callAiService<AiListingAnalyzeResponse>(
      '/internal/v1/listings/analyze',
      'POST',
      dto,
      { id: user.id, role: user.role },
      requestId,
    );
    if (upstream) {
      return upstream;
    }

    // Safe local deterministic fallback + persistent HITL ledger entry
    const cleanNotes = scrubPiiText(dto.rawNotes);
    const rentMatch = cleanNotes.match(/(?:rs\.?|inr|₹)?\s*([1-9]\d{3,5})\b/i);
    const rentAmount = rentMatch ? Number(rentMatch[1]) : undefined;
    const isFamily = /family|meals|pg|home[- ]cooked/i.test(cleanNotes);
    const category: PropertyCategory = isFamily ? 'family_stays' : 'flats_rooms';
    const roomType: RoomType = /2bhk|3bhk|entire flat/i.test(cleanNotes)
      ? 'entire_flat'
      : /shared/i.test(cleanNotes)
        ? 'shared_room'
        : 'private_room';
    const furnishing: FurnishingStatus = /fully furnished/i.test(cleanNotes)
      ? 'fully_furnished'
      : /unfurnished/i.test(cleanNotes)
        ? 'unfurnished'
        : 'semi_furnished';

    const extracted: AiListingDraftPayload = {
      title: `${furnishing.replace('_', ' ')} ${roomType.replace('_', ' ')} in ${dto.localityHint || dto.cityHint || 'Verified Area'}`.slice(
        0,
        110,
      ),
      description: cleanNotes.slice(0, 420),
      category,
      propertyType: 'apartment',
      roomType,
      furnishing,
      locality: dto.localityHint,
      city: dto.cityHint,
      rentAmount,
      mealsOffered: /meals included/i.test(cleanNotes) ? 'included' : 'none',
      amenities: ['WiFi', 'AC', 'Laundry', 'Parking', 'Balcony'].filter((k) =>
        cleanNotes.toLowerCase().includes(k.toLowerCase()),
      ),
      complianceWarnings:
        cleanNotes !== dto.rawNotes
          ? ['Personal email or mobile digits were scrubbed from generated public listing copy.']
          : [],
    };

    const diffSummary = `Proposed draft updates (category=${category}, roomType=${roomType}${
      rentAmount ? `, rent=Rs ${rentAmount}` : ''
    }). Requires explicit human approval.`;

    const action = await this.prisma.aiPendingAction.create({
      data: {
        workflowType: 'listing_ai_draft',
        targetEntityType: 'property',
        targetEntityId: dto.propertyId ?? null,
        requestedBy: user.id,
        status: 'pending_approval',
        proposedPayload: extracted as unknown as Prisma.InputJsonValue,
        diffSummary,
        confidenceScore: 0.72,
        citations: [],
      },
    });

    const latencyMs = Date.now() - startedAt;
    await this.recordFallbackTelemetry({
      requestId,
      feature: 'listing_intelligence',
      model: 'nestjs-deterministic-fallback',
      userId: user.id,
      latencyMs,
      fallbackUsed: true,
      injectionBlocked: false,
      status: 'ok',
    });

    return {
      proposalId: action.id,
      status: 'pending_approval',
      extracted,
      diffSummary,
      confidenceScore: 0.72,
      model: 'nestjs-deterministic-fallback',
      fallbackUsed: true,
      latencyMs,
      estimatedCostUsd: 0,
    };
  }

  async decideListingProposal(
    proposalId: string,
    dto: AiApprovalDecisionDto,
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<AiApprovalDecisionResponse> {
    const proposal = await this.prisma.aiPendingAction.findUnique({
      where: { id: proposalId },
    });

    if (!proposal || proposal.workflowType !== 'listing_ai_draft') {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `AI listing proposal ${proposalId} not found.`,
      });
    }

    if (proposal.status !== 'pending_approval') {
      throw new ConflictException({
        code: ERROR_CODES.BAD_REQUEST,
        message: `AI listing proposal ${proposalId} has already been processed (${proposal.status}).`,
      });
    }

    let ownerId = proposal.requestedBy;
    if (proposal.targetEntityId) {
      const targetProp = await this.prisma.property.findUnique({
        where: { id: proposal.targetEntityId },
        select: { ownerId: true },
      });
      if (!targetProp) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: 'Target property for AI proposal no longer exists.',
        });
      }
      ownerId = targetProp.ownerId;
    }

    if (ownerId !== user.id && proposal.requestedBy !== user.id && user.role !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'You are not authorized to approve or reject this listing proposal.',
      });
    }

    const now = new Date();
    if (dto.decision === 'reject') {
      await this.prisma.aiPendingAction.update({
        where: { id: proposalId },
        data: {
          status: 'rejected',
          reviewerId: user.id,
          reviewNote: dto.reviewNote?.trim() || 'Rejected by owner/moderator',
          reviewedAt: now,
        },
      });
      await this.audit.record({
        actorId: user.id,
        actorRole: user.role,
        eventType: 'ai.listing_proposal_rejected',
        entityType: 'ai_pending_action',
        entityId: proposalId,
        outcome: 'success',
        ipAddress: meta?.ipAddress,
        requestId: meta?.requestId,
        metadata: { targetPropertyId: proposal.targetEntityId },
      });
      return {
        proposalId,
        status: 'rejected',
        appliedEntityType: 'property',
        appliedEntityId: proposal.targetEntityId,
        message: 'AI listing proposal rejected without modifying any property record.',
      };
    }

    const basePayload = (proposal.proposedPayload ?? {}) as Record<string, unknown>;
    const merged = {
      ...basePayload,
      ...(dto.editedUpdates ?? {}),
    } as unknown as AiListingDraftPayload;

    if (proposal.targetEntityId) {
      const updateDto: UpdatePropertyDto = {
        ...(merged.title ? { title: String(merged.title) } : {}),
        ...(merged.description ? { description: String(merged.description) } : {}),
        ...(merged.category ? { category: merged.category as PropertyCategory } : {}),
        ...(merged.propertyType ? { propertyType: merged.propertyType as PropertyType } : {}),
        ...(merged.roomType ? { roomType: merged.roomType as RoomType } : {}),
        ...(merged.furnishing ? { furnishing: merged.furnishing as FurnishingStatus } : {}),
        ...(merged.rentAmount !== undefined ? { rentAmount: Number(merged.rentAmount) } : {}),
        ...(merged.depositAmount !== undefined ? { depositAmount: Number(merged.depositAmount) } : {}),
        ...(merged.maintenanceCharge !== undefined
          ? { maintenanceCharge: Number(merged.maintenanceCharge) }
          : {}),
        ...(Array.isArray(merged.amenities) ? { amenities: merged.amenities.map(String) } : {}),
        ...(Array.isArray(merged.houseRules) ? { houseRules: merged.houseRules.map(String) } : {}),
        ...(merged.mealsOffered ? { mealsOffered: merged.mealsOffered as MealsOffered } : {}),
      };

      await this.propertiesService.updateProperty(
        proposal.targetEntityId,
        user.id,
        user.role as UserRole,
        updateDto,
        { ipAddress: meta?.ipAddress, requestId: meta?.requestId },
      );
    }

    const finalStatus = proposal.targetEntityId ? 'executed' : 'approved';
    await this.prisma.aiPendingAction.update({
      where: { id: proposalId },
      data: {
        status: finalStatus,
        reviewerId: user.id,
        reviewNote: dto.reviewNote?.trim() || 'Approved by user',
        reviewedAt: now,
      },
    });

    await this.audit.record({
      actorId: user.id,
      actorRole: user.role,
      eventType: 'ai.listing_proposal_approved',
      entityType: 'ai_pending_action',
      entityId: proposalId,
      outcome: 'success',
      ipAddress: meta?.ipAddress,
      requestId: meta?.requestId,
      metadata: {
        targetPropertyId: proposal.targetEntityId,
        finalStatus,
      },
    });

    return {
      proposalId,
      status: finalStatus,
      appliedEntityType: 'property',
      appliedEntityId: proposal.targetEntityId,
      message: proposal.targetEntityId
        ? 'AI listing draft approved and applied to property listing.'
        : 'AI listing draft approved for new listing form submission.',
    };
  }

  async runSupportCopilot(
    ticketId: string,
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<AiSupportCopilotResponse> {
    const startedAt = Date.now();
    const requestId = meta?.requestId || `req-sup-ai-${startedAt}`;

    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 6,
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: `Support ticket ${ticketId} not found.`,
      });
    }

    const payload = {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      category: ticket.category,
      subject: ticket.subject,
      description: ticket.description,
      referenceListingId: ticket.referenceListingId,
      recentMessages: ticket.messages.map((m) => scrubPiiText(m.message)),
    };

    const upstream = await this.callAiService<AiSupportCopilotResponse>(
      '/internal/v1/support/copilot',
      'POST',
      payload,
      { id: user.id, role: user.role },
      requestId,
    );
    if (upstream) {
      return upstream;
    }

    // Safe local deterministic fallback + persistent HITL pending action
    const text = `${ticket.subject} ${ticket.description}`.toLowerCase();
    const blocked = INJECTION_GUARD_RE.test(`${ticket.subject} ${ticket.description}`);
    const isUrgent = /scam|fraud|suspicious|upfront|advance transfer|emergency|locked out|harass/i.test(text);
    const isFinancial = /deposit|refund|brokerage|upi|payment/i.test(text);
    const recommendedPriority: TicketPriority = blocked
      ? 'high'
      : isUrgent
        ? 'urgent'
        : isFinancial
          ? 'high'
          : 'medium';
    const recommendedStatus: TicketStatus = isUrgent || isFinancial ? 'in_review' : 'awaiting_user';
    const requiresEscalation = blocked || isUrgent || isFinancial;
    const summary = scrubPiiText(`${ticket.subject}: ${ticket.description}`).slice(0, 260);
    const draftReply = blocked
      ? 'Automated drafting halted due to suspicious instruction patterns. Please review manually.'
      : `Hello,\n\nThank you for contacting Aashvo Support regarding ticket ${ticket.ticketNumber}. ` +
        `${requiresEscalation ? 'We have escalated your case for specialist review. ' : ''}` +
        'Our Trust & Safety team is reviewing your request and will share a verified update shortly.';

    const pending = await this.prisma.aiPendingAction.create({
      data: {
        workflowType: 'support_copilot_reply',
        targetEntityType: 'support_ticket',
        targetEntityId: ticket.id,
        requestedBy: user.id,
        threadId: `ticket:${ticket.id}`,
        status: blocked ? 'rejected' : 'pending_approval',
        proposedPayload: {
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber,
          recommendedPriority,
          recommendedStatus,
          draftReply,
          requiresEscalation,
        } as Prisma.InputJsonValue,
        diffSummary: `Support draft prepared for ${ticket.ticketNumber} (priority=${recommendedPriority}). Moderator approval required.`,
        confidenceScore: blocked ? 0 : 0.75,
        citations: [],
      },
    });

    const latencyMs = Date.now() - startedAt;
    await this.recordFallbackTelemetry({
      requestId,
      feature: 'support_copilot',
      model: blocked ? 'gateway-guardrail' : 'nestjs-deterministic-fallback',
      userId: user.id,
      latencyMs,
      fallbackUsed: !blocked,
      injectionBlocked: blocked,
      status: blocked ? 'blocked' : 'ok',
    });

    return {
      proposalId: pending.id,
      threadId: `ticket:${ticket.id}`,
      ticketId: ticket.id,
      status: blocked ? 'rejected' : 'pending_approval',
      classification: isUrgent ? 'safety_escalation' : ticket.category,
      recommendedPriority,
      recommendedStatus,
      summary,
      riskFlags: blocked ? ['prompt_injection_attempt'] : isUrgent ? ['trust_safety_incident'] : [],
      draftReply,
      requiresEscalation,
      citations: [],
      confidenceScore: blocked ? 0 : 0.75,
      model: blocked ? 'gateway-guardrail' : 'nestjs-deterministic-fallback',
      fallbackUsed: !blocked,
      injectionBlocked: blocked,
      latencyMs,
      estimatedCostUsd: 0,
      traceId: null,
    };
  }

  async decideSupportProposal(
    proposalId: string,
    dto: AiApprovalDecisionDto,
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<AiApprovalDecisionResponse> {
    const proposal = await this.prisma.aiPendingAction.findUnique({
      where: { id: proposalId },
    });

    if (!proposal || proposal.workflowType !== 'support_copilot_reply') {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `Support Copilot proposal ${proposalId} not found.`,
      });
    }

    if (proposal.status !== 'pending_approval') {
      throw new ConflictException({
        code: ERROR_CODES.BAD_REQUEST,
        message: `Support Copilot proposal ${proposalId} was already ${proposal.status}.`,
      });
    }

    if (!proposal.targetEntityId) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Support Copilot proposal is missing target ticket reference.',
      });
    }

    const now = new Date();
    if (dto.decision === 'reject') {
      await this.prisma.aiPendingAction.update({
        where: { id: proposalId },
        data: {
          status: 'rejected',
          reviewerId: user.id,
          reviewNote: dto.reviewNote?.trim() || 'Rejected by moderator',
          reviewedAt: now,
        },
      });
      await this.audit.record({
        actorId: user.id,
        actorRole: user.role,
        eventType: 'ai.support_proposal_rejected',
        entityType: 'ai_pending_action',
        entityId: proposalId,
        outcome: 'success',
        ipAddress: meta?.ipAddress,
        requestId: meta?.requestId,
        metadata: { ticketId: proposal.targetEntityId },
      });
      return {
        proposalId,
        status: 'rejected',
        appliedEntityType: 'support_ticket',
        appliedEntityId: proposal.targetEntityId,
        message: 'Support AI draft rejected; no reply was sent to the user.',
      };
    }

    const payload = (proposal.proposedPayload ?? {}) as Record<string, unknown>;
    const replyText = dto.editedReply?.trim() || String(payload.draftReply || '').trim();
    if (!replyText) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Approved reply cannot be empty.',
      });
    }

    await this.supportService.addTicketMessage(
      proposal.targetEntityId,
      user.id,
      user.role as UserRole,
      { message: replyText },
      { ipAddress: meta?.ipAddress ?? undefined, requestId: meta?.requestId ?? undefined },
    );

    const nextStatus = payload.recommendedStatus as TicketStatus | undefined;
    if (
      nextStatus &&
      ['open', 'in_review', 'awaiting_user', 'resolved', 'closed'].includes(nextStatus)
    ) {
      await this.supportService.updateTicketStatus(
        proposal.targetEntityId,
        user.id,
        user.role as UserRole,
        { status: nextStatus, assignedTo: user.id },
        { ipAddress: meta?.ipAddress ?? undefined, requestId: meta?.requestId ?? undefined },
      );
    }

    await this.prisma.aiPendingAction.update({
      where: { id: proposalId },
      data: {
        status: 'executed',
        reviewerId: user.id,
        reviewNote: dto.reviewNote?.trim() || 'Approved & sent by moderator',
        reviewedAt: now,
      },
    });

    await this.audit.record({
      actorId: user.id,
      actorRole: user.role,
      eventType: 'ai.support_proposal_executed',
      entityType: 'ai_pending_action',
      entityId: proposalId,
      outcome: 'success',
      ipAddress: meta?.ipAddress,
      requestId: meta?.requestId,
      metadata: { ticketId: proposal.targetEntityId },
    });

    return {
      proposalId,
      status: 'executed',
      appliedEntityType: 'support_ticket',
      appliedEntityId: proposal.targetEntityId,
      message: 'Approved AI reply posted to support ticket and status updated.',
    };
  }

  async getMetricsOverview(
    user: AuthenticatedUser,
    meta?: CallMeta,
  ): Promise<
    AiMetricsOverviewResponse & {
      indexedChunks: number;
      aiSidecarReachable: boolean;
      evaluation?: Record<string, unknown> | null;
    }
  > {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [logs, pendingApprovalCount, indexedChunks] = await Promise.all([
      this.prisma.aiTelemetryLog.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      this.prisma.aiPendingAction.count({ where: { status: 'pending_approval' } }),
      this.prisma.aiDocumentChunk.count(),
    ]);

    const total = logs.length;
    const latencies = logs.map((l) => l.latencyMs).sort((a, b) => a - b);
    const avgLatencyMs = total > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / total) : 0;
    const p95Index = Math.max(0, Math.min(total - 1, Math.floor(total * 0.95)));
    const p95LatencyMs = total > 0 ? latencies[p95Index] : 0;
    const totalEstimatedCostUsd = Number(
      logs.reduce((acc, l) => acc + Number(l.estimatedCostUsd), 0).toFixed(6),
    );
    const fallbackRate =
      total > 0 ? Number((logs.filter((l) => l.fallbackUsed).length / total).toFixed(4)) : 0;
    const injectionBlockedCount = logs.filter((l) => l.injectionBlocked).length;

    const featureMap = new Map<string, { requests: number; latencySum: number; costSum: number }>();
    for (const row of logs) {
      const bucket = featureMap.get(row.feature) ?? { requests: 0, latencySum: 0, costSum: 0 };
      bucket.requests += 1;
      bucket.latencySum += row.latencyMs;
      bucket.costSum += Number(row.estimatedCostUsd);
      featureMap.set(row.feature, bucket);
    }

    const byFeature = Array.from(featureMap.entries()).map(([feature, b]) => ({
      feature,
      requests: b.requests,
      avgLatencyMs: b.requests > 0 ? Math.round(b.latencySum / b.requests) : 0,
      costUsd: Number(b.costSum.toFixed(6)),
    }));

    const upstream = await this.callAiService<{ evaluation?: Record<string, unknown> }>(
      '/internal/v1/metrics/overview',
      'GET',
      undefined,
      { id: user.id, role: user.role },
      meta?.requestId,
    );

    return {
      totalRequests24h: total,
      totalEstimatedCostUsd,
      avgLatencyMs,
      p95LatencyMs,
      fallbackRate,
      injectionBlockedCount,
      pendingApprovalCount,
      indexedChunks,
      aiSidecarReachable: upstream !== null,
      evaluation: upstream?.evaluation ?? null,
      byFeature,
    };
  }
}
