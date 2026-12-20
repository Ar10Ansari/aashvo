# AASHVO — AI Transformation Implementation Roadmap

**Branch:** `feat/ai-marketplace-transformation`  
**Owner:** CTO / Principal Architect  

---

## Phase Breakdown & Acceptance Gates

| Phase | Scope & Deliverables | Acceptance Criteria |
| --- | --- | --- |
| **Phase 1: Discovery & Audit** | Discover installed Antigravity skills, inspect repo, verify `pgvector` availability on Neon staging | `docs/AI_READINESS_AUDIT.md`, gap report for unavailable skills, Neon extension verification (`vector 0.8.7`) |
| **Phase 2: Architecture & Security** | Target topology, SQL schema design, OWASP LLM controls, HITL contract specs | `docs/AI_TARGET_ARCHITECTURE.md`, `docs/AI_SECURITY_REQUIREMENTS.md`, `docs/AI_IMPLEMENTATION_ROADMAP.md` |
| **Phase 3: Database Foundation** | Forward-only Prisma SQL migration enabling `vector` + `pg_trgm` and creating `ai_document_chunks`, `ai_pending_actions`, `ai_telemetry_logs` | `prisma validate`, `prisma generate`, clean migration SQL applied idempotently to Neon `aashvo-staging` |
| **Phase 4: Python FastAPI AI Core (`apps/ai`)** | `uv` project, Pydantic v2 contracts, HMAC service auth, prompt-injection sanitizer, PII scrubber, SSRF image validator, direct `google-genai` client with retry/timeout/fallback | `pytest` unit/security tests passing (`0` leaks, fail-closed auth verified) |
| **Phase 5: RAG, Listing & Copilot** | Chunking & ingestion (`properties` + FAQs), Hybrid `pgvector` HNSW + FTS RRF search, grounded citations, Listing Intelligence extraction + multimodal photo assist + HITL proposal, LangGraph Support Copilot (`StateGraph` + tools + HITL interrupt gate) | Offline + mocked Gemini integration tests + LangGraph interrupt/resume tests passing |
| **Phase 6: Evals & Observability** | Golden benchmark dataset (`aashvo_rag_eval.json`), retrieval (`Recall@K`, `MRR`), groundedness & injection-block evaluator, Langfuse tracing + DB telemetry metrics | `docs/AI_EVALUATION_PLAN.md`, `python -m app.evals.run_eval` producing quantitative metrics |
| **Phase 7: NestJS & React Integration** | `@aashvo/contracts` AI types, `apps/api/src/modules/ai/` RBAC gateway/proxy + HITL commit hooks, React AI Search bar (`DiscoverySection`), AI Listing Assistant (`ListPropertyModal`), Admin Copilot & Metrics Console (`AdminModerationModal`) | `npm run typecheck`, `npm run build`, `npm test`, `npm run api:build`, Jest AI controller/IDOR tests passing |
| **Phase 8: Staging Blueprint & Release** | Update `render.staging.yaml`, `apps/ai/.env.example`, CI workflows (`.github/workflows/ai-ci.yml`), `README.md`, finalize `docs/AI_RELEASE_REPORT.md` | All CI checks green cleanly on `feat/ai-marketplace-transformation`, transparent blocker report for external secrets (`GEMINI_API_KEY`, Render deploy approval) |
