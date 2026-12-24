import {
  AiConnect,
  finalAnswer,
  GuardStop,
  McpToolSource,
  runConversation,
  takesToolImages,
  type ChatMessage,
  type ConnectionState,
  type ToolCall,
} from '@tensorpass/aiconnect';
import {
  createApprovalMemory,
  type ApprovalAnswer,
  type ApprovalPolicy,
  type ApprovalRequest,
} from '@tensorpass/aiconnect/approval';
import { createChatGuard, validateQuestion } from '@tensorpass/aiconnect/guards';
import type { AiCitation, AiSearchResponse } from '@aashvo/contracts';
import type { Property } from '../types';
import { searchAashvoAi } from './aiService';
import { apiClient } from './apiClient';

export interface AssistantListingCard {
  id: string;
  title: string;
  city: string;
  locality: string;
  rentAmount: number;
  brokerageFee?: number;
  category?: string;
  mealsOffered?: string;
  familyLivesOnProperty?: boolean;
  amenities?: string[];
  primaryPhotoUrl?: string | null;
}

export interface AssistantTurnMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  mode: 'tensorpass_mcp' | 'aashvo_grounded_ai';
  listings?: AssistantListingCard[];
  citations?: AiCitation[];
  toolsUsed?: string[];
  createdAt: string;
}

export interface AssistantRunParams {
  userQuery: string;
  history: AssistantTurnMessage[];
  properties: Property[];
  turnstileToken?: string | null;
  signal?: AbortSignal;
  onTextDelta?: (text: string) => void;
  onToolCall?: (toolName: string) => void;
  onRequestApproval: (request: ApprovalRequest) => Promise<ApprovalAnswer>;
}

const SYSTEM_INSTRUCTIONS = `You are AASHVO Assistant, an honest, privacy-first accommodation advisor across India.
Rules:
1. Always retrieve real listings, Family Stays, Connect profiles, saved items, or policies via MCP tools before claiming availability, rent, amenities, or meal terms.
2. Never invent rent figures, exact street addresses, contact phone numbers, or compatibility scores.
3. Keep Family Stays distinct: only describe meals as included when mealsOffered='included', optional_extra when mealsOffered='optional_extra', and never fabricate host-family status.
4. Before sending an inquiry with submit_inquiry, always summarize details via prepare_inquiry and obtain explicit confirmation.
5. Remind users never to transfer advance cash before an in-person visit and verified agreement.`;

const AASHVO_APPROVAL_POLICY: ApprovalPolicy = {
  mode: 'ask',
  timeoutMs: 300_000,
  rules: [{ tool: 'submit_inquiry', effect: 'ask' }],
};

function buildAuthedFetch(): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(init?.headers || {});
    const token = apiClient.getAccessToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(input, {
      ...init,
      headers,
      credentials: 'include',
    });
  };
}

export function getMcpEndpointUrl(): string {
  const base = apiClient.getBaseUrl().replace(/\/+$/, '');
  return `${base}/mcp`;
}

function extractListingCards(toolJson: unknown, fallbackProps: Property[]): AssistantListingCard[] {
  if (!toolJson || typeof toolJson !== 'object') return [];
  const obj = toolJson as Record<string, unknown>;
  const rawArrays = [
    Array.isArray(obj.listings) ? obj.listings : [],
    Array.isArray(obj.familyStays) ? obj.familyStays : [],
    Array.isArray(obj.comparison) ? obj.comparison : [],
  ].flat();

  const mapped: AssistantListingCard[] = [];
  for (const row of rawArrays) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.title !== 'string') continue;
    const localMatch = fallbackProps.find((p) => p.id === item.id);
    mapped.push({
      id: item.id,
      title: item.title,
      city: typeof item.city === 'string' ? item.city : (localMatch?.city ?? ''),
      locality: typeof item.locality === 'string' ? item.locality : (localMatch?.locality ?? ''),
      rentAmount: typeof item.rentAmount === 'number' ? item.rentAmount : (localMatch?.rent ?? 0),
      brokerageFee:
        typeof item.brokerageFee === 'number' ? item.brokerageFee : localMatch?.brokerageFee,
      category: typeof item.category === 'string' ? item.category : localMatch?.category,
      mealsOffered:
        typeof item.mealsOffered === 'string' ? item.mealsOffered : localMatch?.mealsOffered,
      familyLivesOnProperty:
        typeof item.familyLivesOnProperty === 'boolean'
          ? item.familyLivesOnProperty
          : localMatch?.familyLivesOnProperty,
      amenities: Array.isArray(item.amenities)
        ? (item.amenities as string[]).slice(0, 6)
        : localMatch?.amenities.slice(0, 6),
      primaryPhotoUrl:
        typeof item.primaryPhotoUrl === 'string'
          ? item.primaryPhotoUrl
          : (localMatch?.images?.[0] ?? null),
    });
  }

  // Handle single get_property_details result
  if (
    mapped.length === 0 &&
    typeof obj.id === 'string' &&
    typeof obj.title === 'string' &&
    typeof obj.rentAmount === 'number'
  ) {
    const photos = Array.isArray(obj.photos) ? obj.photos : [];
    mapped.push({
      id: obj.id,
      title: obj.title,
      city: typeof obj.city === 'string' ? obj.city : '',
      locality: typeof obj.locality === 'string' ? obj.locality : '',
      rentAmount: obj.rentAmount,
      brokerageFee: typeof obj.brokerageFee === 'number' ? obj.brokerageFee : undefined,
      category: typeof obj.category === 'string' ? obj.category : undefined,
      mealsOffered: typeof obj.mealsOffered === 'string' ? obj.mealsOffered : undefined,
      familyLivesOnProperty:
        typeof obj.familyLivesOnProperty === 'boolean' ? obj.familyLivesOnProperty : undefined,
      amenities: Array.isArray(obj.amenities) ? (obj.amenities as string[]).slice(0, 6) : undefined,
      primaryPhotoUrl: typeof photos[0] === 'string' ? photos[0] : null,
    });
  }

  return mapped;
}

class AashvoTensorPassController {
  private aiConnect: AiConnect | null = null;
  private mcpSource: McpToolSource | null = null;
  private readonly approvalMemory = createApprovalMemory();

  getClient(): AiConnect {
    if (!this.aiConnect) {
      // The sign-in always returns to the site's root, as it did when the app had a single
      // address. Left unset, the SDK would send the provider the current page address,
      // which now may be a listing's page or carry the visitor's search in its query.
      this.aiConnect = new AiConnect({ signInCallback: '/' });
    }
    return this.aiConnect;
  }

  getMcpSource(): McpToolSource {
    if (!this.mcpSource) {
      this.mcpSource = new McpToolSource(getMcpEndpointUrl(), 'AashvoWeb', {
        fetch: buildAuthedFetch(),
      });
    }
    return this.mcpSource;
  }

  notifyAuthChanged(): void {
    this.mcpSource?.authorizationChanged();
  }

  getState(): ConnectionState {
    return this.getClient().state;
  }

  subscribe(listener: (state: ConnectionState) => void): () => void {
    return this.getClient().subscribe(listener);
  }

  async connectWallet(): Promise<ConnectionState> {
    await this.getClient().connect();
    return this.getState();
  }

  async signInProvider(account: 'openrouter' | 'tensorpass'): Promise<ConnectionState> {
    await this.getClient().signIn(account);
    return this.getState();
  }

  async disconnect(): Promise<void> {
    await this.getClient().disconnect();
  }

  createGuard() {
    return createChatGuard({
      maxInputLength: 1500,
      denyPatterns: [/postgres(?:ql)?:\/\//i, /JWT_SIGNING_/i, /CLOUDFLARE_TURNSTILE_SECRET_KEY/i],
      withholdPatterns: [/(?<![A-Za-z0-9_])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/],
      safeAnswer:
        'AASHVO stopped this output to protect user privacy and platform credentials. Ask about active listings, amenities, Family Stays, or marketplace policies instead.',
    });
  }

  async runTurn(params: AssistantRunParams): Promise<AssistantTurnMessage> {
    const query = params.userQuery.trim();
    const verdict = validateQuestion(query, { maxInputLength: 1500 });
    if (!verdict.ok) {
      throw new GuardStop('question', verdict.reason);
    }

    const state = this.getState();

    // Path A: Headless TensorPass AI Connect conversation + live NestJS MCP tools
    if (state.status === 'connected') {
      const guard = this.createGuard();
      const mcp = this.getMcpSource();
      const priorMessages: ChatMessage[] = [
        { role: 'system', content: SYSTEM_INSTRUCTIONS },
        ...params.history
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-8)
          .map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
          })),
        { role: 'user', content: query },
      ];

      const collectedCards: AssistantListingCard[] = [];
      const collectedTools: string[] = [];

      const added = await runConversation({
        session: state.session,
        messages: priorMessages,
        tools: mcp,
        maxSteps: 6,
        maxToolCalls: 8,
        signal: params.signal,
        guard,
        toolImages: takesToolImages(state),
        approval: {
          policy: AASHVO_APPROVAL_POLICY,
          memory: this.approvalMemory,
          ask: params.onRequestApproval,
        },
        onText: (chunk) => params.onTextDelta?.(chunk),
        onToolCall: (call: ToolCall) => {
          collectedTools.push(call.name);
          params.onToolCall?.(call.name);
        },
        onToolResult: (_call, textResult) => {
          try {
            const parsed = JSON.parse(textResult);
            const cards = extractListingCards(parsed, params.properties);
            for (const c of cards) {
              if (!collectedCards.some((x) => x.id === c.id)) {
                collectedCards.push(c);
              }
            }
          } catch {
            // Non-JSON text result
          }
        },
      });

      const last = finalAnswer(added);
      return {
        id: `ast-${Date.now()}`,
        role: 'assistant',
        content: last?.content?.trim() || 'Completed tool lookup for your request.',
        mode: 'tensorpass_mcp',
        listings: collectedCards,
        toolsUsed: Array.from(new Set(collectedTools)),
        createdAt: new Date().toISOString(),
      };
    }

    // Path B: Grounded Native AASHVO RAG / Local Marketplace Search fallback when no AI Wallet is connected
    const ragRes: AiSearchResponse = await searchAashvoAi(
      {
        query,
        includePolicies: true,
        topK: 4,
      },
      params.properties,
      params.turnstileToken,
    );

    const matchedListings: AssistantListingCard[] = ragRes.matchedPropertyIds
      .map((id) => params.properties.find((p) => p.id === id))
      .filter((p): p is Property => Boolean(p))
      .map((p) => ({
        id: p.id,
        title: p.title,
        city: p.city,
        locality: p.locality,
        rentAmount: p.rent,
        brokerageFee: p.brokerageFee,
        category: p.category,
        mealsOffered: p.mealsOffered,
        familyLivesOnProperty: p.familyLivesOnProperty,
        amenities: p.amenities.slice(0, 6),
        primaryPhotoUrl: p.images?.[0] ?? null,
      }));

    return {
      id: `ast-${Date.now()}`,
      role: 'assistant',
      content: ragRes.answer,
      mode: 'aashvo_grounded_ai',
      listings: matchedListings,
      citations: ragRes.citations,
      createdAt: new Date().toISOString(),
    };
  }
}

export const tensorpassService = new AashvoTensorPassController();
