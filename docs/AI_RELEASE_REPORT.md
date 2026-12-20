# AASHVO AI Engineering Transformation — Release Report (`docs/AI_RELEASE_REPORT.md`)

**Branch:** `feat/ai-marketplace-transformation`  
**Target Architecture:** React 18 + Vite (`src/`) -> NestJS 11 API (`apps/api/`) -> FastAPI Python 3.13 AI Microservice (`apps/ai/`) + PostgreSQL `pgvector` + Google Gemini (`google-genai`) + LangGraph + Langfuse v3  
**Production Safety Status:** `master`, production `render.yaml`, production Vercel, and production databases remained **completely untouched**.

---

## 1. Skill Audit & Infrastructure Disclosure

- **Installed & Applied Skills:** `supabase`, `supabase-postgres-best-practices`, `vercel-ai-sdk-expert`, `vercel-deployment`, `render-automation`, `react-best-practices`, `gemini-api-dev`, `gemini-api-integration`, `rag-engineer`, `rag-implementation`, `hybrid-search-implementation`, `embedding-strategies`, `vector-database-ops`, `rag-observability-evals`, `langgraph`, `langfuse`, `fastapi-pro`, `python-fastapi-development`, `pydantic-models-py`, `python-testing-patterns`, `prompt-injection-defense`, `llm-app-security`, `llm-evaluation`, `nestjs-expert`, `git-workflow`, `neon-ai-gateway`.
- **Missing Requested Standalone Skills (Verified Absent Locally):** Standalone skill directories for `vercel-ai-gateway`, `vercel-backend`, `render-services`, and `render-monitoring` do not exist in local Antigravity skill roots; covered instead through `vercel-deployment`, `render-automation`, `nestjs-expert`, and codebase audits.

---

## 2. Implemented Capabilities & Key Artifacts

1. **Database & Migration (`apps/api/prisma/migrations/20261205000000_ai_pgvector_foundation/migration.sql` & `apps/api/prisma/schema.prisma`):**
   - Forward-only, idempotent migration enabling `vector` and `pg_trgm` extensions.
   - Created `ai_document_chunks` (`vector(768)` + HNSW `vector_cosine_ops` index + GIN `to_tsvector('english', content)` + GIN JSONB `metadata` + SHA-256 `content_hash`), `ai_pending_actions` (HITL state machine constrained to `pending_approval | approved | rejected | expired | executed`), and `ai_telemetry_logs`.
   - Verified directly against **Neon `aashvo-staging`** (`small-butterfly-15738810` / `aashvo_staging`): `vector 0.8.7`, `pg_trgm 1.6`, `citext 1.8`, all 3 `ai_*` tables, and all 12 primary/HNSW/GIN/btree indexes present; latest migration recorded as `20261205000000_ai_pgvector_foundation`.
   - Upgraded `.github/workflows/api-ci.yml` CI Postgres service image to `pgvector/pgvector:pg16`.

2. **Shared TypeScript Contracts (`packages/contracts/src/ai.ts`):**
   - Added typed request/response contracts across search, RAG citations, ingestion, listing draft extraction, HITL approval decisions, support copilot triage, and AI telemetry metrics.

3. **Python 3.13 + FastAPI AI Microservice (`apps/ai/`):**
   - **Gemini Gateway (`apps/ai/app/llm/gemini_client.py`):** Uses official `google-genai` SDK (`gemini-embedding-001` at `768d` with explicit L2 normalization; `gemini-2.5-flash` structured JSON & SSRF-guarded vision analysis; bounded timeouts/retries + deterministic `fallback_used=True` mode when `GEMINI_API_KEY` is absent).
   - **Hybrid Retrieval & Privacy (`apps/ai/app/db/vector_store.py`, `apps/ai/app/services/chunking.py`):** Masks exact street addresses, phones, emails, keys, and URLs; combines `pgvector` HNSW cosine similarity with Postgres FTS `ts_rank_cd` via RRF (`k=60`).
   - **Security Guardrails (`apps/ai/app/core/security.py`, `apps/ai/app/security/`):** Constant-time `X-Internal-Service-Token` check, `require_staff_actor`, sliding-window rate limiter, SSRF image URL allowlist validator, XML context fencing, and prompt-injection scanner.
   - **LangGraph Support Copilot (`apps/ai/app/agents/support_copilot.py`):** `StateGraph` (`security_guard -> classify_and_summarize -> retrieve_policies -> tool_context_lookup -> draft_resolution -> human_approval_gate`) with `MemorySaver` checkpointing, read-only SLA context tools, and mandatory `ai_pending_actions` HITL gating.
   - **Langfuse v3 & Telemetry (`apps/ai/app/observability/tracer.py`):** PII-scrubbed telemetry exported to PostgreSQL `ai_telemetry_logs` and optionally Langfuse v3 when configured.

4. **NestJS RBAC / IDOR AI Gateway (`apps/api/src/modules/ai/` & `apps/api/src/infrastructure/config/env.schema.ts`):**
   - Exposes `/api/v1/ai/search` (`@Public()`, rate-limited, Postgres keyword fallback), `/api/v1/ai/ingest` (`@Roles('admin')`), `/api/v1/ai/listings/analyze`, `/api/v1/ai/listings/proposals/:id/decision` (owner/admin IDOR-enforced -> calls `PropertiesService.updateProperty`), `/api/v1/ai/support/tickets/:id/copilot` (`@Roles('admin')`), `/api/v1/ai/support/proposals/:id/decision` (`@Roles('admin')` -> dispatches via `SupportService.addTicketMessage` & `updateTicketStatus`), and `/api/v1/ai/metrics/overview` (`@Roles('admin')`).

5. **React 18 UI Integrations (`src/components/ai/`, `src/services/aiService.ts`):**
   - `AskAashvoAiPanel` inside `DiscoverySection` (grounded hybrid search & clickable citations).
   - `AiListingAssistantCard` inside `ListPropertyModal` (notes extraction + HITL "Approve & Apply Draft" workflow).
   - `AiOpsDashboardPanel` + LangGraph Support Copilot controls inside `AdminModerationModal`.

6. **CI & Staging Blueprint (`render.staging.yaml`, `.github/workflows/ai-ci.yml`):**
   - Added `.github/workflows/ai-ci.yml` (`ruff`, `mypy`, `pytest`, offline eval gate).
   - Added isolated `aashvo-ai-staging` Python service & staging env placeholders to `render.staging.yaml` without altering production `render.yaml`.

---

## 3. Observed Verification Results

| Stack / Suite | Command Executed | Result |
|---|---|---|
| **Python Linter** | `uv run ruff check app tests` | **Passed** (`All checks passed!`) |
| **Python Typechecker** | `uv run mypy app` | **Passed** (`Success: no issues found in 28 source files`) |
| **Python Unit & API Tests** | `uv run pytest -v` | **21 passed** (`0 failed`, `0 skipped`) |
| **Offline Eval Benchmark** | `uv run python -m app.evals.run_eval` | **Passed Gate** (`mode="offline_degraded_baseline"`, `totalCases=8`, `meanRecallAt5=1.0`, `mrr=1.0`, `citationCoverageRate=1.0`, `meanGroundedness=0.9666`, `injectionBlockRate=1.0`, `piiLeakRate=0.0`, `triageEscalationAccuracy=1.0`) |
| **Contracts & Prisma** | `npm run contracts:build` & `prisma validate` | **Passed** |
| **NestJS API Build & Typecheck** | `npm --workspace=apps/api run typecheck && nest build` | **Passed** (`0` errors) |
| **NestJS API Unit Suites (Filtered)** | `jest test/config.validation.spec.ts test/ai-gateway.spec.ts test/domain.unit.spec.ts test/exception-filter.spec.ts test/google-token-verifier.unit.spec.ts test/logger-redaction.spec.ts --runInBand` | **6 suites passed, 35 tests passed** (`0` failed; uses mocked Prisma/services for `ai-gateway.spec.ts`) |
| **NestJS Foundation Boot (`AppModule`)** | `jest test/app.integration.spec.ts --runInBand` | **7 passed, 1 failed** (`/health/live`, `AppModule` DI boot with `AiModule`, OpenAPI 3 generation, CORS, `ValidationPipe`, 401 checks passed; `/api/v1/health/ready` returned `503` because local test PostgreSQL `127.0.0.1:5433` is stopped after session restart) |
| **Frontend Build & Vitest** | `npm run typecheck && npm run build && npm test` | **Passed** (`vite build` succeeded; **31 test files passed, 316 tests passed**) |

---

## 4. Known Gaps & Owner Actions Required for Live Staging

1. **Live Gemini & Langfuse Credentials:** `GEMINI_API_KEY`, `LANGFUSE_PUBLIC_KEY`, and `LANGFUSE_SECRET_KEY` are intentionally unset locally, so live Google Gemini API calls (`mode="live_gemini"`) and Langfuse remote ingestion have not yet been exercised against upstream servers. Set these secrets in Render Staging (`aashvo-ai-staging`) plus a shared `AI_INTERNAL_SHARED_SECRET` and `AI_SERVICE_URL` on `aashvo-api-staging`, then run `uv run python -m app.evals.run_eval` with `GEMINI_API_KEY` set to validate live Gemini accuracy/latency before enabling public AI traffic.
2. **Post-Merge Blueprint Branch Alignment:** `render.staging.yaml` retains `branch: infra/neon-staging` per existing staging release guardrails; merge `feat/ai-marketplace-transformation` into `infra/neon-staging` when ready for Render staging deployment.
