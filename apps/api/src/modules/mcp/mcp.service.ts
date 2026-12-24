import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { maskPublicAddress } from '../../common/utils/privacy-mask.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { AuditService } from '../audit/audit.module';
import {
  type CandidateCompatibilityInput,
  computeDetailedCompatibility,
  ConnectService,
} from '../connect/connect.service';
import { FamilyStaysService } from '../family-stays/family-stays.service';
import { InquiriesService } from '../inquiries/inquiries.service';
import { PropertiesService } from '../properties/properties.service';
import { SavedService } from '../saved/saved.service';
import type { AuthenticatedUser } from '../users/users.types';
import { ALLOWED_MCP_TOOLS, MCP_TOOL_CATALOG, type McpToolName } from './mcp.tools';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface McpSessionState {
  id: string;
  protocolVersion: string;
  createdAt: number;
  lastSeenAt: number;
  userId: string | null;
}

const SUPPORTED_PROTOCOL_VERSIONS = [
  '2026-07-28',
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_SESSIONS = 2000;
const TOOL_TIMEOUT_MS = 8000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_CALLS = 60;
const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000;
const MAX_IDEMPOTENCY_ENTRIES = 500;
/**
 * Safety limit for sentences the server builds from profile text. The longest one joins every
 * shared locality (20 entries of up to 120 characters), so genuine text is never cut.
 */
const MAX_GENERATED_TEXT_LEN = 3000;

const PROMPT_INJECTION_RE =
  /\b(?:ignore\s+(?:previous|prior|all)\s+(?:instructions|rules|prompts)|reveal\s+(?:system\s+prompt|api\s+key|secret)|dump\s+all\s+users|drop\s+table)\b|<\/?system>/i;

function scrubUntrustedText(raw: string | null | undefined, maxLen = 400): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ' ')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/(?<![A-Za-z0-9_])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[REDACTED_PHONE]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, '[REDACTED_DB_URL]')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
}

/** Scrubs each entry of a free-text list, such as amenities or target localities. */
function scrubUntrustedList(raw: readonly string[] | null | undefined, maxLen: number): string[] {
  return (raw ?? []).map((item) => scrubUntrustedText(item, maxLen));
}

/**
 * Scrubs every string inside server-built data that embeds text typed by users, such as a
 * compatibility breakdown. Numbers, booleans and dates pass through unchanged.
 */
function scrubUntrustedDeep<T>(value: T, maxLen: number): T {
  if (typeof value === 'string') return scrubUntrustedText(value, maxLen) as T;
  if (Array.isArray(value)) return value.map((item) => scrubUntrustedDeep(item, maxLen)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, scrubUntrustedDeep(item, maxLen)]),
    ) as T;
  }
  return value;
}

function assertNoInjection(text: string | undefined, fieldName: string): void {
  if (!text) return;
  if (PROMPT_INJECTION_RE.test(text)) {
    throw new BadRequestException({
      code: 'MCP_PROMPT_INJECTION_BLOCKED',
      message: `Disallowed instruction-override pattern detected in "${fieldName}".`,
    });
  }
}

/**
 * Checks every string argument of a tool call, including strings inside lists. Running it on
 * the whole argument object means a free-text field added to a schema later is covered too;
 * enum, id and phone values can never match the pattern, so checking them is harmless.
 */
function assertArgsFreeOfInjection(args: unknown): void {
  if (!args || typeof args !== 'object') return;
  for (const [fieldName, value] of Object.entries(args)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item === 'string') assertNoInjection(item, fieldName);
    }
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  toolName: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Tool "${toolName}" exceeded ${timeoutMs}ms execution timeout.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);
  private readonly sessions = new Map<string, McpSessionState>();
  private readonly rateBuckets = new Map<string, number[]>();
  private readonly inquiryIdempotencyCache = new Map<
    string,
    { createdAt: number; payload: unknown }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly propertiesService: PropertiesService,
    private readonly familyStaysService: FamilyStaysService,
    private readonly connectService: ConnectService,
    private readonly savedService: SavedService,
    private readonly inquiriesService: InquiriesService,
    private readonly aiService: AiService,
    private readonly audit: AuditService,
  ) {}

  private pruneSessions(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastSeenAt > SESSION_TTL_MS) {
        this.sessions.delete(id);
      }
    }
    while (this.sessions.size >= MAX_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (!oldestKey) break;
      this.sessions.delete(oldestKey);
    }
  }

  hasSession(sessionId: string): boolean {
    const entry = this.sessions.get(sessionId);
    if (!entry) return false;
    if (Date.now() - entry.lastSeenAt > SESSION_TTL_MS) {
      this.sessions.delete(sessionId);
      return false;
    }
    entry.lastSeenAt = Date.now();
    return true;
  }

  deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  private createSession(requestedProtocol: unknown, userId: string | null): McpSessionState {
    this.pruneSessions();
    const versionStr = typeof requestedProtocol === 'string' ? requestedProtocol : '';
    const negotiated = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(versionStr)
      ? versionStr
      : '2025-11-25';
    const session: McpSessionState = {
      id: randomUUID(),
      protocolVersion: negotiated,
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
      userId,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  private enforceRateLimit(actorKey: string): void {
    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const existing = this.rateBuckets.get(actorKey) ?? [];
    const active = existing.filter((ts) => ts >= cutoff);
    if (active.length >= RATE_LIMIT_MAX_CALLS) {
      throw new BadRequestException({
        code: 'MCP_RATE_LIMITED',
        message: 'Too many assistant tool requests. Please wait a moment and retry.',
      });
    }
    active.push(now);
    if (this.rateBuckets.size >= 5000 && !this.rateBuckets.has(actorKey)) {
      const oldestKey = this.rateBuckets.keys().next().value;
      if (oldestKey) this.rateBuckets.delete(oldestKey);
    }
    this.rateBuckets.set(actorKey, active);
  }

  private buildServerCard(publicOrigin: string) {
    const cleanOrigin = publicOrigin.replace(/\/+$/, '');
    return {
      name: 'aashvo-marketplace',
      title: 'AASHVO Marketplace & Connect MCP',
      description:
        'Verified rental properties, Family Stays, deterministic 7-dimension Connect flatmate matching, saved shortlists, and human-confirmed inquiries.',
      version: '1.0.0',
      remotes: [
        {
          type: 'streamable-http',
          url: `${cleanOrigin}/api/v1/mcp`,
        },
      ],
    };
  }

  getAiCatalog(publicOrigin: string) {
    return {
      catalogVersion: '1.0',
      entries: [
        {
          type: 'application/mcp-server-card+json',
          data: this.buildServerCard(publicOrigin),
        },
      ],
    };
  }

  getServerCard(publicOrigin: string) {
    return this.buildServerCard(publicOrigin);
  }

  async handleJsonRpc(
    message: JsonRpcRequest,
    context: {
      caller: AuthenticatedUser | null;
      ipAddress?: string | null;
      requestId?: string | null;
      sessionId?: string | null;
    },
  ): Promise<{ response: JsonRpcResponse | null; createdSession?: McpSessionState }> {
    if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
      return {
        response: {
          jsonrpc: '2.0',
          id: message?.id ?? null,
          error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' },
        },
      };
    }

    // Notifications (no id) acknowledge cleanly without JSON-RPC response body
    if (message.id === undefined || message.id === null) {
      return { response: null };
    }

    if (message.method === 'initialize') {
      const session = this.createSession(
        message.params?.protocolVersion,
        context.caller?.id ?? null,
      );
      return {
        createdSession: session,
        response: {
          jsonrpc: '2.0',
          id: message.id,
          result: {
            protocolVersion: session.protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: 'aashvo-marketplace-mcp',
              version: '1.0.0',
            },
            instructions:
              'Use read-only tools for grounded property, Family Stays, flatmate compatibility, and policy data. Never fabricate rent/addresses, and require explicit user confirmation before submit_inquiry.',
          },
        },
      };
    }

    if (message.method === 'ping') {
      return {
        response: { jsonrpc: '2.0', id: message.id, result: {} },
      };
    }

    if (message.method === 'tools/list') {
      return {
        response: {
          jsonrpc: '2.0',
          id: message.id,
          result: {
            tools: MCP_TOOL_CATALOG.map((t) => ({
              name: t.name,
              title: t.title,
              description: t.description,
              inputSchema: t.inputSchema,
              annotations: t.annotations,
            })),
          },
        },
      };
    }

    if (message.method === 'tools/call') {
      const toolName = typeof message.params?.name === 'string' ? message.params.name : '';
      const rawArgs =
        message.params?.arguments && typeof message.params.arguments === 'object'
          ? (message.params.arguments as Record<string, unknown>)
          : {};

      const descriptor = ALLOWED_MCP_TOOLS.get(toolName as McpToolName);
      if (!descriptor) {
        return {
          response: {
            jsonrpc: '2.0',
            id: message.id,
            result: {
              isError: true,
              content: [
                { type: 'text', text: `Tool "${toolName}" is not in the AASHVO allowlist.` },
              ],
            },
          },
        };
      }

      if (
        descriptor.requiresAuth &&
        (!context.caller || context.caller.accountStatus !== 'active')
      ) {
        return {
          response: {
            jsonrpc: '2.0',
            id: message.id,
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: `AUTH_REQUIRED: Please sign in to AASHVO before calling "${descriptor.name}".`,
                },
              ],
            },
          },
        };
      }

      const parsed = descriptor.schema.safeParse(rawArgs);
      if (!parsed.success) {
        const issueSummary = parsed.error.issues
          .map((i) => `${i.path.join('.') || 'args'}: ${i.message}`)
          .join('; ');
        return {
          response: {
            jsonrpc: '2.0',
            id: message.id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `INVALID_ARGUMENTS: ${issueSummary}` }],
            },
          },
        };
      }

      const actorKey = context.caller
        ? `user:${context.caller.id}`
        : `ip:${context.ipAddress ?? 'unknown'}`;
      try {
        this.enforceRateLimit(actorKey);
        assertArgsFreeOfInjection(parsed.data);
        const resultData = await withTimeout(
          this.executeAllowedTool(descriptor.name, parsed.data, context),
          TOOL_TIMEOUT_MS,
          descriptor.name,
        );

        await this.audit.record({
          actorId: context.caller?.id ?? null,
          actorRole: context.caller?.role ?? 'anonymous',
          eventType: 'mcp.tool.executed',
          entityType: 'mcp_tool',
          entityId: descriptor.name,
          outcome: 'success',
          ipAddress: context.ipAddress,
          requestId: context.requestId,
          metadata: { sessionId: context.sessionId ?? null },
        });

        return {
          response: {
            jsonrpc: '2.0',
            id: message.id,
            result: {
              isError: false,
              content: [{ type: 'text', text: JSON.stringify(resultData) }],
              structuredContent: resultData,
            },
          },
        };
      } catch (err: unknown) {
        const messageText = err instanceof Error ? err.message : 'Tool execution failed.';
        this.logger.warn(
          `MCP tool ${descriptor.name} failed: ${scrubUntrustedText(messageText, 180)}`,
        );
        await this.audit.record({
          actorId: context.caller?.id ?? null,
          actorRole: context.caller?.role ?? 'anonymous',
          eventType: 'mcp.tool.failed',
          entityType: 'mcp_tool',
          entityId: descriptor.name,
          outcome: 'failure',
          ipAddress: context.ipAddress,
          requestId: context.requestId,
          metadata: { reason: scrubUntrustedText(messageText, 140) },
        });
        return {
          response: {
            jsonrpc: '2.0',
            id: message.id,
            result: {
              isError: true,
              content: [{ type: 'text', text: scrubUntrustedText(messageText, 240) }],
            },
          },
        };
      }
    }

    return {
      response: {
        jsonrpc: '2.0',
        id: message.id,
        error: { code: -32601, message: `Method "${message.method}" is not implemented.` },
      },
    };
  }

  private async executeAllowedTool(
    toolName: McpToolName,
    args: any,
    context: {
      caller: AuthenticatedUser | null;
      ipAddress?: string | null;
      requestId?: string | null;
      sessionId?: string | null;
    },
  ): Promise<Record<string, unknown>> {
    switch (toolName) {
      case 'search_properties': {
        assertNoInjection(args.city, 'city');
        assertNoInjection(args.locality, 'locality');
        const res = await this.propertiesService.searchProperties({
          city: args.city,
          locality: args.locality,
          category: args.category,
          roomType: args.roomType,
          furnishing: args.furnishing,
          genderPreference: args.genderPreference,
          minRent: args.minRent,
          maxRent: args.maxRent,
          amenities: args.amenities,
          limit: args.limit ?? 8,
          page: 1,
        });
        return {
          total: res.pagination.total,
          listings: res.data.map((item) => ({
            id: item.id,
            title: scrubUntrustedText(item.title, 140),
            category: item.category,
            propertyType: item.propertyType,
            roomType: item.roomType,
            furnishing: item.furnishing,
            locality: scrubUntrustedText(item.locality, 120),
            city: scrubUntrustedText(item.city, 80),
            maskedAddress: scrubUntrustedText(maskPublicAddress('', item.locality, item.city), 240),
            rentAmount: item.rentAmount,
            depositAmount: item.depositAmount,
            maintenanceCharge: item.maintenanceCharge,
            providerType: item.providerType,
            familyLivesOnProperty: item.familyLivesOnProperty,
            mealsOffered: item.mealsOffered,
            optionalMealCost: item.optionalMealCost,
            amenities: scrubUntrustedList(item.amenities.slice(0, 12), 80),
            availableFrom: scrubUntrustedText(item.availableFrom, 80),
            primaryPhotoUrl: item.primaryPhotoUrl,
          })),
        };
      }

      case 'search_family_stays': {
        assertNoInjection(args.city, 'city');
        assertNoInjection(args.locality, 'locality');
        const res = await this.familyStaysService.searchFamilyStays({
          city: args.city,
          locality: args.locality,
          mealsOffered: args.mealsOffered,
          minRent: args.minRent,
          maxRent: args.maxRent,
          limit: args.limit ?? 8,
          page: 1,
        });
        return {
          total: res.pagination.total,
          familyStays: res.data.map((stay) => ({
            id: stay.id,
            title: scrubUntrustedText(stay.title, 140),
            locality: scrubUntrustedText(stay.locality, 120),
            city: scrubUntrustedText(stay.city, 80),
            maskedAddress: scrubUntrustedText(maskPublicAddress('', stay.locality, stay.city), 240),
            rentAmount: stay.rentAmount,
            depositAmount: stay.depositAmount,
            familyLivesOnProperty: true,
            verifiedHostFamily: true,
            mealsOffered: stay.mealsOffered,
            mealsExplanation:
              stay.mealsOffered === 'included'
                ? 'Home-cooked meals are included in monthly rent.'
                : stay.mealsOffered === 'optional_extra'
                  ? `Home-cooked meals are optional for ₹${stay.optionalMealCost ?? 'custom fee'}/mo extra.`
                  : 'Meals are not included (stay only).',
            optionalMealCost: stay.optionalMealCost,
            amenities: scrubUntrustedList(stay.amenities.slice(0, 12), 80),
            primaryPhotoUrl: stay.primaryPhotoUrl,
          })),
        };
      }

      case 'get_property_details': {
        const detail = await this.propertiesService.getPropertyById(
          args.propertyId,
          context.caller?.id,
          context.caller?.role,
        );
        return {
          id: detail.id,
          title: scrubUntrustedText(detail.title, 160),
          description: scrubUntrustedText(detail.description, 600),
          category: detail.category,
          propertyType: detail.propertyType,
          roomType: detail.roomType,
          furnishing: detail.furnishing,
          locality: scrubUntrustedText(detail.locality, 120),
          city: scrubUntrustedText(detail.city, 80),
          state: detail.state ? scrubUntrustedText(detail.state, 80) : detail.state,
          // Always preserve privacy-safe masked address to AI tool responses
          maskedAddress: scrubUntrustedText(
            maskPublicAddress(detail.addressShort, detail.locality, detail.city),
            240,
          ),
          rentAmount: detail.rentAmount,
          depositAmount: detail.depositAmount,
          maintenanceCharge: detail.maintenanceCharge,
          brokerageFee: detail.brokerageFee,
          electricityRatePerUnit: detail.electricityRatePerUnit,
          familyLivesOnProperty: detail.familyLivesOnProperty,
          mealsOffered: detail.mealsOffered,
          optionalMealCost: detail.optionalMealCost,
          amenities: scrubUntrustedList(detail.amenities, 80),
          houseRules: detail.houseRules.map((r) => scrubUntrustedText(r, 120)),
          availableFrom: scrubUntrustedText(detail.availableFrom, 80),
          ownerFirstName: scrubUntrustedText(detail.owner?.fullName, 120).split(/\s+/)[0] || 'Host',
          ownerVerified: Boolean(detail.owner?.idVerified || detail.owner?.phoneVerified),
          photos: detail.photos.slice(0, 6).map((p) => p.photoUrl),
        };
      }

      case 'discover_flatmates': {
        assertNoInjection(args.city, 'city');
        assertNoInjection(args.locality, 'locality');
        const list = await this.connectService.discoverCandidates(context.caller?.id, {
          city: args.city,
          locality: args.locality,
          gender: args.gender,
          minBudget: args.minBudget,
          maxBudget: args.maxBudget,
          hasRoom: args.hasRoom,
          roomType: args.roomType,
          foodHabit: args.foodHabit,
          sleepRoutine: args.sleepRoutine,
        });
        const limit = args.limit ?? 6;
        return {
          totalReturned: Math.min(limit, list.length),
          candidates: list.slice(0, limit).map((c) => ({
            userId: c.userId,
            displayName: scrubUntrustedText(c.displayName, 60),
            occupation: scrubUntrustedText(c.occupation, 80),
            city: scrubUntrustedText(c.city, 80),
            targetLocalities: scrubUntrustedList(c.targetLocalities, 120),
            budgetMax: c.budgetMax,
            hasRoom: c.hasRoom,
            foodHabit: c.foodHabit,
            sleepRoutine: c.sleepRoutine,
            cleanliness: c.cleanliness,
            smoking: scrubUntrustedText(c.smoking, 64),
            petFriendly: c.petFriendly,
            verified: c.verified,
            compatibilityScore: c.compatibility?.overallScore ?? null,
            compatibilityReasons: scrubUntrustedList(
              c.compatibility?.explanations,
              MAX_GENERATED_TEXT_LEN,
            ),
            bio: scrubUntrustedText(c.bio, 220),
          })),
        };
      }

      case 'get_compatibility_explanation': {
        const callerId = context.caller!.id;
        if (args.targetUserId === callerId) {
          throw new BadRequestException('Cannot explain compatibility with your own profile.');
        }

        const [block, callerFlatmate, callerPref, targetFlatmate] = await Promise.all([
          this.prisma.userBlock.findFirst({
            where: {
              OR: [
                { blockerId: callerId, blockedId: args.targetUserId },
                { blockerId: args.targetUserId, blockedId: callerId },
              ],
            },
            select: { id: true },
          }),
          this.prisma.flatmateProfile.findUnique({ where: { userId: callerId } }),
          this.prisma.userMatchingPreference.findUnique({ where: { userId: callerId } }),
          this.prisma.flatmateProfile.findFirst({
            where: {
              userId: args.targetUserId,
              isPublished: true,
              discoveryHidden: false,
              profile: { user: { accountStatus: 'active', deletedAt: null } },
            },
            include: { profile: { select: { fullName: true } } },
          }),
        ]);

        if (block) {
          throw new BadRequestException('Target profile is blocked and unavailable.');
        }
        if (!targetFlatmate) {
          throw new BadRequestException('Target flatmate profile is not published or visible.');
        }
        // The other person typed these, so they are scrubbed once here and reused below.
        const targetName = scrubUntrustedText(targetFlatmate.profile.fullName, 120);
        const targetCity = scrubUntrustedText(targetFlatmate.city, 80);
        if (!callerFlatmate) {
          return {
            hasCallerFlatmateProfile: false,
            deterministicScoreAvailable: false,
            message:
              'Create and publish your AASHVO Connect flatmate profile to unlock deterministic 7-dimension compatibility scores.',
            targetSummary: {
              userId: targetFlatmate.userId,
              displayName: targetName,
              city: targetCity,
              budgetMax: Number(targetFlatmate.budgetMax),
              foodHabit: targetFlatmate.foodHabit,
              sleepRoutine: targetFlatmate.sleepRoutine,
              cleanliness: targetFlatmate.cleanliness,
            },
          };
        }

        const customWeights = callerPref
          ? {
              budget: callerPref.budgetWeight,
              location: callerPref.locationWeight,
              lifestyle: callerPref.lifestyleWeight,
              food: callerPref.foodWeight,
              sleep: callerPref.sleepWeight,
              moveIn: callerPref.moveInWeight,
              interests: callerPref.interestsWeight,
            }
          : undefined;

        const callerInput: CandidateCompatibilityInput = {
          country: callerFlatmate.country,
          state: callerFlatmate.state,
          city: callerFlatmate.city,
          targetLocalities: callerFlatmate.targetLocalities,
          budgetMin: callerFlatmate.budgetMin ? Number(callerFlatmate.budgetMin) : null,
          budgetMax: Number(callerFlatmate.budgetMax),
          moveInDate: callerFlatmate.moveInDate,
          moveInFlexible: callerFlatmate.moveInFlexible,
          foodHabit: callerFlatmate.foodHabit,
          sleepRoutine: callerFlatmate.sleepRoutine,
          cleanliness: callerFlatmate.cleanliness,
          smoking: callerFlatmate.smoking,
          drinking: callerFlatmate.drinking,
          petFriendly: callerFlatmate.petFriendly,
          socialLifestyle: callerFlatmate.socialLifestyle,
          wfhHabits: callerFlatmate.wfhHabits,
          interests: callerFlatmate.interests,
        };
        const targetInput: CandidateCompatibilityInput = {
          country: targetFlatmate.country,
          state: targetFlatmate.state,
          city: targetFlatmate.city,
          targetLocalities: targetFlatmate.targetLocalities,
          budgetMin: targetFlatmate.budgetMin ? Number(targetFlatmate.budgetMin) : null,
          budgetMax: Number(targetFlatmate.budgetMax),
          moveInDate: targetFlatmate.moveInDate,
          moveInFlexible: targetFlatmate.moveInFlexible,
          foodHabit: targetFlatmate.foodHabit,
          sleepRoutine: targetFlatmate.sleepRoutine,
          cleanliness: targetFlatmate.cleanliness,
          smoking: targetFlatmate.smoking,
          drinking: targetFlatmate.drinking,
          petFriendly: targetFlatmate.petFriendly,
          socialLifestyle: targetFlatmate.socialLifestyle,
          wfhHabits: targetFlatmate.wfhHabits,
          interests: targetFlatmate.interests,
        };

        const breakdown = computeDetailedCompatibility(callerInput, targetInput, customWeights);
        const tradeoffs: string[] = [];
        if (callerFlatmate.sleepRoutine !== targetFlatmate.sleepRoutine) {
          tradeoffs.push(
            `Schedule difference: You prefer ${callerFlatmate.sleepRoutine}, while ${targetName} prefers ${targetFlatmate.sleepRoutine}.`,
          );
        }
        if (callerFlatmate.foodHabit !== targetFlatmate.foodHabit) {
          tradeoffs.push(
            `Kitchen preferences: ${callerFlatmate.foodHabit} vs ${targetFlatmate.foodHabit}.`,
          );
        }
        if (callerFlatmate.cleanliness !== targetFlatmate.cleanliness) {
          tradeoffs.push(
            `Cleanliness cadence: ${callerFlatmate.cleanliness} vs ${targetFlatmate.cleanliness}.`,
          );
        }

        const sharedInterests = callerFlatmate.interests.filter((i) =>
          targetFlatmate.interests.some((t) => t.toLowerCase() === i.toLowerCase()),
        );
        const icebreakers = [
          sharedInterests.length > 0
            ? `Ask about ${scrubUntrustedText(sharedInterests[0], 60)} and how they balance shared space in ${targetCity}.`
            : `Ask how they prefer splitting kitchen utensils, cleaning rosters, and monthly utilities.`,
          'Align on guest visits, work-from-home call hours, and move-in readiness before exchanging deposits.',
        ];

        return {
          hasCallerFlatmateProfile: true,
          deterministicScoreAvailable: true,
          targetUserId: targetFlatmate.userId,
          targetName,
          overallScore: breakdown.overallScore,
          dimensions: scrubUntrustedDeep(breakdown, MAX_GENERATED_TEXT_LEN),
          tradeoffs,
          icebreakers,
          safetyNotice:
            'Always keep initial chats inside AASHVO and inspect the property or meet safely before making any advance payment.',
        };
      }

      case 'compare_properties': {
        const uniqueIds = Array.from(new Set<string>(args.propertyIds));
        const details = await Promise.all(
          uniqueIds.map((id) =>
            this.propertiesService.getPropertyById(id, context.caller?.id, context.caller?.role),
          ),
        );
        return {
          count: details.length,
          comparison: details.map((d) => ({
            id: d.id,
            title: scrubUntrustedText(d.title, 120),
            city: scrubUntrustedText(d.city, 80),
            locality: scrubUntrustedText(d.locality, 120),
            category: d.category,
            roomType: d.roomType,
            furnishing: d.furnishing,
            rentAmount: d.rentAmount,
            depositAmount: d.depositAmount,
            maintenanceCharge: d.maintenanceCharge,
            brokerageFee: d.brokerageFee,
            familyLivesOnProperty: d.familyLivesOnProperty,
            mealsOffered: d.mealsOffered,
            optionalMealCost: d.optionalMealCost,
            estimatedMonthlyRecurring:
              d.rentAmount + d.maintenanceCharge + (d.optionalMealCost ?? 0),
            amenities: scrubUntrustedList(d.amenities, 80),
          })),
        };
      }

      case 'get_saved_properties': {
        const caller = context.caller!;
        const saved = await this.savedService.getSavedItems(caller.id, {
          itemType: args.itemType,
        });
        return {
          total: saved.length,
          savedItems: saved.map((s) => ({
            id: s.id,
            itemType: s.itemType,
            targetId: s.targetId,
            title: scrubUntrustedText(s.title, 120),
            subtitle: s.subtitle ? scrubUntrustedText(s.subtitle, 120) : null,
            city: scrubUntrustedText(s.city, 80),
            locality: s.locality ? scrubUntrustedText(s.locality, 120) : null,
            priceMonthly: s.priceMonthly ?? null,
            isAvailable: s.isAvailable,
            availabilityStatus: s.availabilityStatus,
            notes: s.notes ? scrubUntrustedText(s.notes, 180) : null,
            savedAt: s.savedAt,
          })),
        };
      }

      case 'prepare_inquiry': {
        const caller = context.caller!;
        assertNoInjection(args.message, 'message');
        let targetLabel = '';
        let recipientId = '';

        if (args.propertyId) {
          const prop = await this.propertiesService.getPropertyById(
            args.propertyId,
            caller.id,
            caller.role,
          );
          if (prop.ownerId === caller.id) {
            throw new BadRequestException('Self-inquiry blocked: you own this listing.');
          }
          recipientId = prop.ownerId;
          targetLabel = `${prop.title} (${prop.locality}, ${prop.city})`;

          const duplicate = await this.prisma.interestRequest.findFirst({
            where: { senderId: caller.id, propertyId: args.propertyId, status: 'pending' },
            select: { id: true },
          });
          if (duplicate) {
            throw new BadRequestException('You already have a pending inquiry for this property.');
          }
        } else if (args.targetFlatmateId) {
          const fm = await this.prisma.flatmateProfile.findFirst({
            where: { id: args.targetFlatmateId, isPublished: true, discoveryHidden: false },
            include: { profile: { select: { fullName: true } } },
          });
          if (!fm) throw new BadRequestException('Target flatmate profile not found.');
          if (fm.userId === caller.id) {
            throw new BadRequestException('Self-inquiry blocked: cannot inquire your own profile.');
          }
          recipientId = fm.userId;
          targetLabel = `${fm.profile.fullName} (${fm.city})`;

          const duplicate = await this.prisma.interestRequest.findFirst({
            where: {
              senderId: caller.id,
              targetFlatmateId: args.targetFlatmateId,
              status: 'pending',
            },
            select: { id: true },
          });
          if (duplicate) {
            throw new BadRequestException(
              'You already have a pending inquiry for this flatmate candidate.',
            );
          }
        }

        if (recipientId) {
          const block = await this.prisma.userBlock.findFirst({
            where: {
              OR: [
                { blockerId: caller.id, blockedId: recipientId },
                { blockerId: recipientId, blockedId: caller.id },
              ],
            },
            select: { id: true },
          });
          if (block) {
            throw new BadRequestException('Cannot send inquiry because a user block exists.');
          }
        }

        return {
          previewOnly: true,
          confirmationRequired: true,
          targetLabel: scrubUntrustedText(targetLabel, 140),
          propertyId: args.propertyId ?? null,
          targetFlatmateId: args.targetFlatmateId ?? null,
          moveInDate: args.moveInDate ?? null,
          proposedMessage:
            args.message ??
            `Hi, I'm interested in ${scrubUntrustedText(targetLabel, 80)} and would love to discuss availability and schedule a visit.`,
          warnings: [
            'No inquiry has been sent yet. Confirm explicitly to submit.',
            'Never transfer booking deposits or token money before an in-person inspection and verified agreement.',
          ],
        };
      }

      case 'submit_inquiry': {
        const caller = context.caller!;
        assertNoInjection(args.message, 'message');

        const idemKey = args.idempotencyKey ? `${caller.id}:${args.idempotencyKey}` : undefined;
        if (idemKey) {
          const cached = this.inquiryIdempotencyCache.get(idemKey);
          if (cached && Date.now() - cached.createdAt < IDEMPOTENCY_TTL_MS) {
            return { ...(cached.payload as Record<string, unknown>), idempotentReplay: true };
          }
        }

        const profile = await this.prisma.profile.findUnique({
          where: { id: caller.id },
          select: { fullName: true, email: true, phoneNumber: true },
        });
        if (!profile) {
          throw new BadRequestException(
            'User profile record is required before sending inquiries.',
          );
        }

        const resolvedPhone = (args.senderPhone ?? profile.phoneNumber ?? '').replace(
          /[\s\-()]/g,
          '',
        );
        if (!/^\+?[1-9]\d{9,14}$/.test(resolvedPhone)) {
          throw new BadRequestException(
            'A valid contact phone number is required to submit an inquiry (verify your phone in My Profile or provide senderPhone).',
          );
        }

        const created = await this.inquiriesService.createInquiry(
          caller.id,
          caller.role,
          {
            propertyId: args.propertyId,
            targetFlatmateId: args.targetFlatmateId,
            senderName: profile.fullName,
            senderEmail: profile.email,
            senderPhone: resolvedPhone,
            moveInDate: args.moveInDate,
            message: args.message,
          },
          { ipAddress: context.ipAddress, requestId: context.requestId },
        );

        const resultPayload = {
          submitted: true,
          inquiryId: created.id,
          status: created.status,
          targetType: created.targetType,
          targetTitle: created.targetTitle ? scrubUntrustedText(created.targetTitle, 160) : null,
          createdAt: created.createdAt,
        };

        if (idemKey) {
          while (this.inquiryIdempotencyCache.size >= MAX_IDEMPOTENCY_ENTRIES) {
            const oldest = this.inquiryIdempotencyCache.keys().next().value;
            if (!oldest) break;
            this.inquiryIdempotencyCache.delete(oldest);
          }
          this.inquiryIdempotencyCache.set(idemKey, {
            createdAt: Date.now(),
            payload: resultPayload,
          });
        }

        return resultPayload;
      }

      case 'get_marketplace_guidance': {
        assertNoInjection(args.topic, 'topic');
        const ragRes = await this.aiService.search(
          {
            query: args.topic,
            city: args.city,
            includePolicies: true,
            topK: 4,
          },
          context.caller,
          { ipAddress: context.ipAddress, requestId: context.requestId },
        );
        return {
          answer: scrubUntrustedText(ragRes.answer, 1200),
          grounded: ragRes.grounded,
          confidenceScore: ragRes.confidenceScore,
          citations: ragRes.citations.map((c) => ({
            sourceType: c.sourceType,
            sourceId: c.sourceId,
            title: scrubUntrustedText(c.title, 120),
            snippet: scrubUntrustedText(c.snippet, 220),
          })),
        };
      }
    }
  }
}
