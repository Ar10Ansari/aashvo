# AASHVO — AI Readiness Audit

**Date:** December 5, 2026  
**Repository:** `D:/Projects/AASHVO` (`Ar10Ansari/aashvo`)  
**Audited Branch Baseline:** `infra/neon-staging` (`9bda15b`) -> Feature Branch: `feat/ai-marketplace-transformation`  
**Audit Method:** Direct code, schema, deployment blueprint, skill catalog, and Neon staging database inspection (no assumptions from documentation claims).

---

## 1. Existing Architecture Verification

| Layer | Verified Implementation | Location | Readiness |
| --- | --- | --- | --- |
| **Frontend SPA** | React 18, TypeScript 5.7, Vite 6, Tailwind 3.4, Three.js, Framer Motion | `src/`, `vercel.json` | Production-built (`30/30` Vitest files / `313` tests passing on prior baseline) |
| **Core Backend API** | NestJS 11 modular monolith (`15+` modules), Express, Prisma ORM `6.19`, Zod env schema, Helmet, Pino structured redaction, ThrottlerGuard, RS256 JWT + `RefreshSession` family rotation | `apps/api/src/` | Clean build & typecheck; PostgreSQL integration suites verified in CI (`Postgres 16`) |
| **Shared Contracts** | TypeScript domain views & enums built before SPA/API (`@aashvo/contracts`) | `packages/contracts/` | Verified build dependency for Vercel & Render |
| **Staging Database** | Neon PostgreSQL 18 (`aashvo-staging`, `small-butterfly-15738810`, `aws-ap-southeast-1`) | Verified via Neon MCP | `35` public tables; `citext 1.8` installed; `vector 0.8.7` and `pg_trgm 1.6` available (`installed_version = null`, ready to enable) |
| **AI Microservice** | **None existed prior to this transformation** | N/A | Required greenfield addition as isolated FastAPI service (`apps/ai/`) |

---

## 2. Database & pgvector Readiness

Direct SQL audit against `aashvo-staging` confirmed:
- `pg_available_extensions` includes **`vector` (`0.8.7`)** and **`pg_trgm` (`1.6`)**, though neither was enabled yet.
- Existing tables `properties`, `property_photos`, `flatmate_profiles`, `support_tickets`, `ticket_messages`, `ticket_audit_events`, and `faqData` provide structured domain inputs, **with zero pre-existing vector columns, chunk tables, AI pending-action tables, or LLM telemetry logs**.
- Public row counts on `aashvo-staging` at audit start: `properties = 0`, `flatmate_profiles = 0`, `support_tickets = 0`, `profiles = 0`. Seed/ingestion pipelines must therefore populate both marketplace listings and Aashvo policy/FAQ knowledge safely without assuming pre-loaded production rows.

---

## 3. Security, Privacy & Governance Gaps Identified for AI

1. **Address & PII Masking Boundary:** `properties` contains private `address_short`, precise `latitude`/`longitude`, and relational links to owner email/phone. Vector chunk ingestion **must strictly mask/omit private addresses, coordinates, emails, phone numbers, and verification documents** before generating embeddings or exposing RAG context.
2. **Untrusted Text Injection Surface:** Property titles/descriptions (`5000` chars), support ticket descriptions (`5000` chars), and search queries represent direct & indirect prompt-injection vectors. Input validation, injection detection, and strict XML boundary isolation (`<untrusted_context>`) are mandatory before Gemini calls.
3. **Human-in-the-Loop Gate Requirement:** Updating published property fields (`rent_amount`, `deposit_amount`, `amenities`, `description`) or replying/reclassifying customer support tickets autonomously creates severe business and financial risk (e.g., promising refunds or altering prices). Both flows require persisted draft proposals (`ai_pending_actions`) and explicit human authorization.
4. **No Exposed AI Credentials:** Browsers on Vercel must never carry `GEMINI_API_KEY` or Langfuse secrets; all frontend AI traffic routes through NestJS RS256/RBAC guards (`/api/v1/ai/*`) to the private internal FastAPI service (`apps/ai/`) authenticated via HMAC/shared service token (`X-Internal-Service-Token`).

---

## 4. Infrastructure, Credentials & Skill Availability Audit

- **Installed Runtime & Tooling:** Node.js `v24.x` (CI pinned `22`), Python `3.13.14` & `3.14.3`, `uv 0.11.28`.
- **Local PostgreSQL State:** Local Windows `postgresql-x64-18` runs on port `5432` while `apps/api/.env` targets local Docker port `5433`. Local AI unit & integration tests must isolate cleanly from Neon staging and production unless explicitly authorized.
- **Credentials State During Audit:** `GEMINI_API_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_PUBLIC_KEY` are currently unset in local process environment (`False`). All live Gemini calls and Langfuse ingestion must implement strict secret-presence guards, retries/timeouts, and deterministic degraded fallback behavior while preserving verified live-SDK paths when keys are supplied.
- **Installed Skills Used & Reported Gaps:**
  - **Installed & Applied:** `supabase`, `supabase-postgres-best-practices`, `vercel-ai-sdk-expert`, `vercel-deployment`, `react-best-practices`, `render-automation`, `gemini-api-dev`, `gemini-api-integration`, `rag-engineer`, `rag-implementation`, `hybrid-search-implementation`, `embedding-strategies`, `vector-database-ops`, `rag-observability-evals`, `langgraph`, `langfuse`, `fastapi-pro`, `python-fastapi-development`, `pydantic-models-py`, `python-testing-patterns`, `prompt-injection-defense`, `llm-app-security`, `llm-evaluation`, `nestjs-expert`, `git-workflow`.
  - **Unavailable Skills (Explicitly Reported):** Standalone `vercel-ai-gateway`, `vercel-backend`, `render-services`, and `render-monitoring` skills are not installed (`render-automation` targets Composio/Rube MCP rather than direct Render CLI; `neon-ai-gateway` is installed as an alternative gateway reference).

---

## 5. Readiness Verdict

Aashvo has an unusually strong transactional, auth, and frontend foundation, making it **architecturally ready** for AI integration—provided AI capabilities are introduced as a strictly gated, evaluated, zero-trust Python FastAPI microservice behind NestJS RBAC, backed by `pgvector` on PostgreSQL 18, official `google-genai` SDK (`gemini-embedding-001` + `gemini-2.5-flash` / `gemini-3.5-flash`), LangGraph HITL workflows, and explicit evaluation/cost telemetry.
