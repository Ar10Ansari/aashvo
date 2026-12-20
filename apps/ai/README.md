# Aashvo AI Microservice (`apps/ai`)

Internal Python 3.13 + FastAPI service powering Aashvo's Google Gemini (`google-genai`), PostgreSQL `pgvector` Hybrid RRF retrieval, Listing Intelligence, LangGraph Support Copilot (HITL), Langfuse PII-masked telemetry, and offline/online evaluation harness.

> **Security Boundary:** All browser traffic terminates at the NestJS gateway (`apps/api`, `/api/v1/ai/*`), which enforces RS256 JWT auth, RBAC, IDOR ownership checks, and rate limiting before forwarding requests over the private network with `X-Internal-Service-Token` + actor context headers.

## Quickstart

```powershell
cd apps/ai
uv sync --extra dev
uv run pytest
uv run python -m app.evals.run_eval
```
