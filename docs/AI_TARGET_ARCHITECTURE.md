# AASHVO — Target AI System Architecture

**Version:** 1.0.0  
**Branch:** `feat/ai-marketplace-transformation`  
**Core Principle:** Preserve React + NestJS + PostgreSQL/Prisma core marketplace authority while isolating all LLM/RAG/agent compute inside a dedicated Python + FastAPI service (`apps/ai/`).

---

## 1. High-Level Multi-Service Topology

```mermaid
flowchart LR
  User["User / Host / Admin Browser<br/>(React 18 SPA on Vercel)"]
  Nest["Core Marketplace API<br/>(NestJS 11 on Render)"]
  AI["Aashvo AI Microservice<br/>(Python + FastAPI on Render)"]
  PG["PostgreSQL 18 + pgvector<br/>(Neon Staging / Prod DB)"]
  Gemini["Google Gemini API<br/>(google-genai SDK)"]
  Langfuse["Langfuse Cloud / Self-Hosted<br/>(Traces & Prompt Versions)"]

  User -->|"HTTPS + RS256 JWT / Cookie"| Nest
  Nest -->|"CRUD, Auth, Trust, Moderation"| PG
  Nest -->|"Internal HTTPS + X-Internal-Service-Token + Actor Headers"| AI
  AI -->|"HNSW pgvector + FTS RRF + Telemetry + HITL Actions"| PG
  AI -->|"Embeddings & Structured Generation"| Gemini
  AI -->|"Redacted OpenTelemetry/SDK Spans (Optional)"| Langfuse
```

### Trust Boundaries & Component Responsibilities

| Component | Technology | Owns | Explicitly Does NOT Own |
| --- | --- | --- | --- |
| **Web Client (`src/`)** | React 18, TypeScript, Tailwind | AI Search UI, Listing Assistant diff viewer, Admin Support Copilot & AI Metrics console | Gemini keys, direct FastAPI access, raw database access |
| **Core API (`apps/api/`)** | NestJS 11, Prisma 6.19 | AuthN/AuthZ (RS256 JWT + RBAC), public/owner IDOR enforcement, transactional persistence (`properties`, `ticket_messages`), rate limiting, Nest-to-AI proxy | Vector math, chunking, prompt engineering, LangGraph state machines |
| **AI Microservice (`apps/ai/`)** | Python 3.13, FastAPI, Pydantic v2, `google-genai`, LangGraph, `psycopg` + `pgvector`, Langfuse | Chunking, Gemini embeddings (`gemini-embedding-001`, `768d`), Hybrid RRF retrieval, structured extraction, multimodal image insights, LangGraph support copilot, evaluation harness | Public unauthenticated traffic, direct user password auth, autonomous DB mutations without approval |
| **Data Plane (`PostgreSQL + pgvector`)** | PostgreSQL 18 (`vector 0.8.7`, `pg_trgm`) | `ai_document_chunks`, `ai_pending_actions`, `ai_telemetry_logs`, core relational tables | Storing raw prompts/PII inside vector metadata |

---

## 2. Core AI Workflows

### Workflow A: Hybrid RAG Property Search & Policy Q&A

```mermaid
flowchart TD
  Q["User Natural Language Query + UI Filters"] --> Sanitize["1. Structural & Prompt-Injection Guard"]
  Sanitize --> Embed["2. Gemini Embedding<br/>(gemini-embedding-001, 768d normalized)"]
  Sanitize --> Lexical["3. Postgres FTS Query<br/>(ts_rank_cd + pg_trgm fallback)"]
  Embed --> VectorSQL["pgvector HNSW Cosine Search<br/>+ Strict Status='active' & Metadata Filters"]
  Lexical --> VectorSQL
  VectorSQL --> RRF["4. Reciprocal Rank Fusion (RRF)<br/>Score(d) = Σ 1/(60 + rank)"]
  RRF --> Mask["5. Mask PII / Verify Only Safe Public Fields"]
  Mask --> Synth["6. Gemini Structured Grounded Answer<br/>with Explicit Citations"]
  Synth --> Telemetry["7. Record ai_telemetry_logs + Langfuse Span"]
```

- **Why Direct `google-genai` + Raw `psycopg` SQL for RAG?** Transparent control over SQL metadata filters, exact HNSW cosine + `ts_rank_cd` RRF fusion, deterministic L2 normalization for MRL 768-dimension Gemini embeddings, zero hidden framework latency, and strict citation verification.

### Workflow B: AI Listing Intelligence (Human-Approved Update Gate)

1. Owner or Admin provides raw notes (e.g., messy WhatsApp/copy-paste description) and/or an uploaded public room image URL (checked by SSRF allowlist guard).
2. `apps/ai` calls Gemini `generate_content` with `response_schema` (Pydantic V2) -> extracts clean structured attributes (`title`, `city`, `locality`, `roomType`, `propertyType`, `furnishing`, `rentAmount`, `depositAmount`, `maintenanceCharge`, `amenities`, `houseRules`), generates an editorial Aashvo-tone `description`, suggests a `roomTag` if an image was supplied, and surfaces compliance checks (`disguisedBrokerFlag`, `advancePaymentWarning`, `familyStayEligibilityNote`).
3. If targeting an existing listing (`propertyId`), FastAPI persists a **`pending_approval`** proposal row in `ai_pending_actions` with field diffs. NestJS authorizes ownership (`property.ownerId === user.id || user.role === 'admin'`) before updating `properties`. During new listing creation in `ListPropertyModal`, extracted fields populate an interactive review drawer requiring explicit user click (**Approve & Apply**).

### Workflow C: LangGraph Support Copilot (Stateful + Human-in-the-Loop)

```mermaid
stateDiagram-v2
  [*] --> SecurityGuard: Ticket + Staff Actor
  SecurityGuard --> InjectionBlocked: Risk Score >= Threshold
  SecurityGuard --> ClassifySummarize: Safe Content
  ClassifySummarize --> RetrievePolicies: Extract Category, Priority, Scam Flags
  RetrievePolicies --> ToolContextLookup: pgvector FAQ + Safety Rules
  ToolContextLookup --> DraftResolution: Bounded Allowlisted Tools Only
  DraftResolution --> HumanApprovalGate: Save Draft in ai_pending_actions
  HumanApprovalGate --> Executed: Staff Approves / Edits in Admin Console
  HumanApprovalGate --> Rejected: Staff Discards Draft
  InjectionBlocked --> [*]
  Executed --> [*]
  Rejected --> [*]
```

- **State & Interrupt Boundary:** The LangGraph workflow (`StateGraph`) isolates intermediate reasoning, enforces bounded allowlisted tools (`lookup_ticket_summary`, `lookup_listing_cost_summary`, `lookup_rental_trust_policy`), pauses before external delivery, and writes the pending resolution to `ai_pending_actions`. Only verified staff (`@Roles('admin')`) can approve/edit and send via `SupportService`.

---

## 3. Data Schema Extensions (`20261205000000_ai_pgvector_foundation`)

1. **`ai_document_chunks`**: Stores chunked property narratives & FAQ/safety policies with `vector(768)` HNSW index (`m=16, ef_construction=64`), GIN full-text index, `content_hash` SHA-256 deduplication, and sanitized `metadata JSONB`.
2. **`ai_pending_actions`**: Shared HITL audit table tracking `workflow_type`, `target_entity_type`, `target_entity_id`, `proposed_payload`, `diff_summary`, `confidence_score`, `citations`, `status`, `reviewer_id`, and `reviewed_at`.
3. **`ai_telemetry_logs`**: Immutable cost, token, latency (`retrieval_ms`, `generation_ms`, total `latency_ms`), `fallback_used`, `injection_blocked`, and `langfuse_trace_id` log per AI call.

---

## 4. Resilience, Latency & Cost Controls

- **Model Tiering:** `gemini-2.5-flash` (default) / `gemini-3.5-flash` (configured primary chat/multimodal model) for low-latency structured extraction & RAG synthesis; `gemini-embedding-001` (`768d`) for compact vector storage (`3.0 KB/chunk` vs `12 KB/chunk` at 3072d).
- **Timeouts & Retries:** Hard per-request Gemini HTTP timeout (`20s` for generation, `10s` for embeddings), bounded jittered retry (`max_attempts=2` on transient 429/503 only), plus NestJS downstream proxy timeout (`25s`).
- **Degraded Fallbacks:** When `GEMINI_API_KEY` is unconfigured or upstream Gemini times out, RAG degrades transparently to PostgreSQL FTS + metadata retrieval (`fallback_used=true`), and Support Copilot / Listing Intelligence return deterministic rule-based structured extraction flagged `fallback_used=true` so tests/CI and outage windows fail gracefully without hiding fallback state.
