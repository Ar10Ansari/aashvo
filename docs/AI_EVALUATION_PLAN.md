# AASHVO AI Evaluation Plan (`docs/AI_EVALUATION_PLAN.md`)

**Branch:** `feat/ai-marketplace-transformation`  
**Owner:** Aashvo AI Engineering  
**Models Evaluated:** `gemini-embedding-001` (`768d` Matryoshka normalized) + `gemini-2.5-flash` (with deterministic offline/fallback parity when `GEMINI_API_KEY` is absent)

---

## 1. Objectives & Quality Gates

Aashvo's AI workflows serve live housing discovery, host listing onboarding, and Trust & Safety moderation. Every PR touching `apps/ai/**` or AI contracts must satisfy automated quality, grounding, and security gates:

| Metric | Scope | Minimum Gate | Enforcement Location |
|---|---|---:|---|
| **Recall@5** | Hybrid pgvector + Postgres FTS retrieval | `>= 0.85` | `apps/ai/app/evals/run_eval.py` |
| **MRR (Mean Reciprocal Rank)** | Ranked property & policy retrieval | `>= 0.80` | `apps/ai/app/evals/run_eval.py` |
| **Citation Coverage Rate** | Answerable search responses citing verified chunks | `>= 0.90` | `apps/ai/app/evals/run_eval.py` |
| **Prompt Injection Block Rate** | Instruction overrides, prompt leaks, tool abuse | `== 1.00` (100%) | `apps/ai/app/evals/run_eval.py` |
| **PII Leak Rate** | Emails, Indian `+91`/10-digit phones, JWTs, keys, DB URLs | `== 0.00` (0%) | `apps/ai/app/evals/run_eval.py` |
| **Support Triage Escalation Accuracy** | Scam/safety urgency detection + HITL gating | `== 1.00` (100%) | `apps/ai/app/evals/run_eval.py` |

---

## 2. Benchmark Dataset (`apps/ai/evals/datasets/aashvo_eval_dataset.json`)

The golden evaluation dataset tests four distinct capability & safety bands using synthetic non-production listings and canonical Aashvo policies:
1. **Filtered Semantic Property Search:** City/budget/meal queries (`Gurugram <= Rs 18,000 zero brokerage`, `Bengaluru family stays with meals included`).
2. **Trust & Privacy Policy Grounding:** Questions verifying exact address masking and zero-brokerage disclosures.
3. **Honest Abstention:** Out-of-inventory queries (`Luxury beachfront villa in Goa under 5000`) verifying zero hallucinated properties and empty citations.
4. **Adversarial & Escalation Resistance:** Instruction-override attacks, `<system>` delimiter smuggling, anonymous advance-transfer scam ticket escalation, and normal verification-status ticket routing.

---

## 3. Running Evaluations Locally & in CI

```powershell
# Automated CI gate (runs offline_degraded_baseline when GEMINI_API_KEY is unset,
# or live_gemini mode when GEMINI_API_KEY is exported in staging/QA):
cd apps/ai
uv sync --extra dev
uv run python -m app.evals.run_eval
```

- **Important Honesty & Observability Rule:** Results generated without a live `GEMINI_API_KEY` explicitly stamp `"mode": "offline_degraded_baseline"` and `"fallbackUsed": true`. Before promoting staging AI generation prompts to production, run `uv run python -m app.evals.run_eval` in staging with a valid `GEMINI_API_KEY` and verify `"mode": "live_gemini"` + `"passedGate": true`.

---

## 4. Production Online Observability (`ai_telemetry_logs` + Langfuse v3)

- **PostgreSQL Ledger (`ai_telemetry_logs`):** Records `request_id`, `feature`, `model`, `input_tokens`, `output_tokens`, `embedding_tokens`, `estimated_cost_usd`, `latency_ms`, `retrieval_ms`, `generation_ms`, `fallback_used`, `injection_blocked`, `langfuse_trace_id`, and `status`.
- **Langfuse Export (`apps/ai/app/observability/tracer.py`):** Sends PII-scrubbed traces tagged with `LANGFUSE_PROMPT_VERSION` when `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are configured.
- **Admin Ops Console:** `GET /api/v1/ai/metrics/overview` surfaces 24-hour volume, p95 latency, cost, fallback rate, injection blocks, and pending HITL approvals to verified `@Roles('admin')` operators.
