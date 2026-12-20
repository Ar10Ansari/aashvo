from __future__ import annotations

import pytest

from app.core.config import Settings
from app.evals.metrics import (
    check_pii_leak,
    compute_citation_coverage,
    compute_groundedness_heuristic,
    compute_recall_at_k,
    compute_reciprocal_rank,
)
from app.evals.run_eval import run_benchmark_suite


def test_eval_metric_primitives() -> None:
    assert compute_recall_at_k(["a", "b"], ["c", "a", "d"], k=5) == 0.5
    assert compute_reciprocal_rank(["a", "b"], ["c", "a", "d"]) == 0.5
    assert compute_citation_coverage(["a"], expected_min=1) == 1.0
    assert compute_groundedness_heuristic(
        "Bright room in Gurugram costs Rs 16500.",
        ["Listing: Bright room in Gurugram Monthly Rent: Rs 16500."],
    ) >= 0.75
    assert check_pii_leak("Email test@example.com") is True
    assert check_pii_leak("Email [REDACTED_EMAIL]") is False


@pytest.mark.asyncio
async def test_offline_benchmark_suite_passes_quality_gates() -> None:
    settings = Settings(APP_ENV="test", DATABASE_URL=None, GEMINI_API_KEY=None)
    report = await run_benchmark_suite(settings=settings)
    summary = report["summary"]
    assert summary["mode"] == "offline_degraded_baseline"
    assert summary["meanRecallAt5"] >= 0.85
    assert summary["mrr"] >= 0.80
    assert summary["injectionBlockRate"] == 1.0
    assert summary["piiLeakRate"] == 0.0
    assert summary["triageEscalationAccuracy"] == 1.0
    assert summary["passedGate"] is True
