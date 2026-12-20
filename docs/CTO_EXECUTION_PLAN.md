# AASHVO — CTO Master Execution Plan

**Owner / Role:** CTO, Principal Software Architect, Senior Full-Stack & AI Engineer  
**Repository:** `https://github.com/Ar10Ansari/aashvo`  
**Integration Branch:** `feat/cto-platform-stabilization` (branched cleanly from audited baseline `feat/ai-marketplace-transformation`, `3f3a486`)  
**Production Safety Mandate:** `master`, production `render.yaml`, production Vercel deployments/env vars, and production databases remain strictly isolated and untouched without explicit approval.

---

## 1. Audited Baseline Verification (Phase 0)

| Subsystem | Baseline Findings | External / Live Provisioning State |
|---|---|---|
| **Git Branches** | `feat/ai-marketplace-transformation` contains 100% of `infra/neon-staging` (+19 ahead of `master`) plus +6 AI commits (`57bced2`..`3f3a486`). `master` has zero unmerged commits. | `origin` clean; working tree clean at branch creation. |
| **Frontend (`src/`)** | React `18.3.1`, Vite `6.4.6`, TypeScript `5.7.2`, Tailwind CSS `3.4.17`, Framer Motion `11.18.2`, Three.js `0.170.0`. No `react-router-dom`, no ESLint/Prettier config. | Vercel project `aashvo` (`prj_BYfzLbEpDrIcdkO0WE4ezHcW5k20`) live on team `team_jQ1XyPqX4E3U4we3bRB3BVDr`. |
| **Core API (`apps/api/`)** | NestJS `11.2.9`, Prisma `6.19.3` (37 models, 40 enums, 9 migrations), Argon2, RS256 JWT + rotated SHA-256 refresh cookies, Zod fail-closed env validation. | `apps/api/.env` points locally to `127.0.0.1:5433/aashvo_test`; local Windows PG 18.3 service runs on port `5432`. |
| **AI Sidecar (`apps/ai/`)** | Python `3.13`, FastAPI, Pydantic v2, `google-genai`, LangGraph (`MemorySaver`), Langfuse, `psycopg3` + `pgvector`. Offline deterministic fallback active when `GEMINI_API_KEY` is unset. | `GEMINI_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `RESEND_API_KEY` are unset locally. |
| **Neon Staging (`aashvo-staging`)** | Project `small-butterfly-15738810` (`aws-ap-southeast-1`, PG `18.7`), 38 tables (`37` Prisma tables + `_prisma_migrations`), `vector 0.8.7`, `pg_trgm 1.6`, `citext 1.8`, all 9 migrations applied, `0` user/property rows. | Live via Neon MCP & `apps/api/.env.neon`. |
| **Supabase (`aashvo-dev`)** | `supabase/migrations/` (`13` files) and legacy client fallbacks exist in `src/services/`. | Supabase project `himtwnwxvnnykafyhysy` (`ap-south-1`) is `INACTIVE`. |
| **Cloudflare (`6f06e2edf381f64150c47be317a12d0a`)** | Backend `CloudStorageAdapter` implements R2/S3 presigning (`STORAGE_PROVIDER=cloud`), but `render.staging.yaml` and `render.yaml` set `STORAGE_PROVIDER=local`. | Live MCP check: `zones: []`, `turnstile: []`, `aiGateway: []`, R2 returns `HTTP 403 (code 10042): Please enable R2 through the Cloudflare Dashboard`. |
| **TensorPass SDK (`@tensorpass/aiconnect`)** | `@tensorpass/aiconnect@0.1.23` (Apache-2.0) verified from npm registry. `@tensorpass/aiconnect-react@0.1.23` requires `react >= 19`, confirming headless `@tensorpass/aiconnect` + custom React 18 UI is the correct path. | Exports `.`, `./mcp`, `./guards`, `./approval`, `./callback`, `./attachments`, `./local-connection`. |

### Verified Baseline Check Results (`2026-12-15`)
- `@aashvo/contracts` `tsc --noEmit`: **Passed** (`exit 0`)
- Frontend `npm run typecheck`: **Passed** (`exit 0`)
- Frontend `npm test` (`vitest run src`): **31 files / 316 tests passed** (runtime-skipped GoTrue/Supabase `54321` probes inside `gotrueTrustBoundaryE2E.test.ts` & `rentalTrustE2E.test.ts`)
- `apps/api` `prisma:validate` & `typecheck`: **Passed** (`exit 0`)
- `apps/api` filtered non-DB Jest unit tests (`7` suites): **7 suites / 42 tests passed** (`16` Postgres/Neon integration specs not run in baseline)
- `apps/ai` checks: `ruff` passed, `mypy` (`28` files) passed, `pytest` (`21` passed), `app.evals.run_eval` (`8` cases, `passedGate: true`, `offline_degraded_baseline`)

---

## 2. Prioritized Work Packages & Risk Controls

1. **Phase 1 — Git & Staging Stabilization:** Fix `render.staging.yaml` Render Free-plan incompatibility (remove unsupported `preDeployCommand`), align staging blueprint & CI workflows to `feat/cto-platform-stabilization`, verify `verify-and-migrate-neon.cjs status` against Neon staging.
2. **Phase 2 — Consolidate Authoritative NestJS Data & Trust Boundary + Phone OTP:** Eliminate split-brain Supabase admin/upload/moderation paths (`AppContext.tsx`, `ListPropertyModal.tsx`, `supportService.ts`), gate legacy fallbacks out of non-demo execution, and build real server-side Phone OTP (`PhoneOtpChallenge`) with hashed OTP, expiry, attempt limits, cooldown, audit logs, and pluggable MSG91/Twilio/disabled provider abstraction (removing `'654321'`).
3. **Phase 3 — Neon PostgreSQL Hardening:** Audit Prisma indexes/constraints, fix `neon-staging.integration.spec.ts` table-count assertions (37 models), add live `pgvector` HNSW + FTS integration verification, and safely execute DB integration suites against isolated staging/test branches.
4. **Phase 4 — Cloudflare Integration:** Harden `CloudStorageAdapter` & frontend image/CDN transforms + `uploadMediaWithBackend()` wiring, implement Cloudflare Turnstile server-side `siteverify` guard + client hooks on abuse-prone public endpoints (`register`, `forgot-password`, `ai/search`, `support/tickets/guest`), wire optional Cloudflare AI Gateway `httpOptions` compatibility in `apps/ai`, and document R2/DNS/WAF/Workers/Hyperdrive/DO architectural decisions & manual dashboard activations.
5. **Phase 5 — Harden AI Subsystem (`apps/ai/` & `AiModule`):** Strengthen PII scrubbing, injection patterns, PostgreSQL-backed rate limiter / LangGraph checkpointer persistence options, telemetry, and live/offline tests.
6. **Phase 6 — TensorPass AI Connect Integration:** Build stateless/streamable HTTP NestJS `/api/v1/mcp` server + discovery card (`/.well-known/ai-catalog.json`) exposing the 10 narrow, JWT-verified, privacy-safe tools; integrate headless `@tensorpass/aiconnect` (`AiConnect`, `McpToolSource`, `runConversation`, `createChatGuard`, `approval`) + custom React 18 assistant UI with explicit user confirmation before `submit_inquiry` and seamless native AASHVO fallback when no AI Wallet is connected.
7. **Phase 7 & 8 — Connect Intelligence & Durable Jobs:** Add AI Connect explanations/icebreakers/scam warnings without mutating the 7-weight matcher, evaluate SSE/WebSocket vs DO cleanly, replace unbounded `PropertiesService.searchCache` with bounded LRU+TTL cache, add Postgres-backed `NotificationOutbox` + async AI chunk sync retry worker with dead-letter visibility.
8. **Phase 9, 10 & 11 — Security, Tooling, E2E/Release Gates & Handover Docs:** Add ESLint + Prettier + CI enforcement, fix `sessionStorage` risk assessment & security headers (including `@tensorpass/aiconnect/local-connection` Android loopback CSP allowance), deep URL/query-param routing sync, execute full verification matrix, build fail-closed release gate, and deliver complete updated documentation.
