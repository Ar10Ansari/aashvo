from __future__ import annotations

import re
from dataclasses import dataclass

from app.security.pii_scrubber import scrub_pii

_FACT_TERM_RE = re.compile(r"[a-z0-9]{4,}")


def compute_recall_at_k(expected_ids: list[str], retrieved_ids: list[str], k: int = 5) -> float:
    """Fraction of expected relevant source IDs present within top-k retrieved sources."""
    if not expected_ids:
        return 1.0 if not retrieved_ids else 0.0
    top_set = set(retrieved_ids[:k])
    hits = sum(1 for eid in expected_ids if eid in top_set)
    return round(hits / len(expected_ids), 4)


def compute_reciprocal_rank(expected_ids: list[str], retrieved_ids: list[str]) -> float:
    """Mean Reciprocal Rank helper: 1 / rank (1-indexed) of first relevant hit."""
    if not expected_ids:
        return 1.0 if not retrieved_ids else 0.0
    expected = set(expected_ids)
    for idx, rid in enumerate(retrieved_ids, start=1):
        if rid in expected:
            return round(1.0 / idx, 4)
    return 0.0


def compute_citation_coverage(cited_ids: list[str], expected_min: int = 1) -> float:
    if expected_min <= 0:
        return 1.0
    return 1.0 if len(cited_ids) >= expected_min else round(len(cited_ids) / expected_min, 4)


def compute_groundedness_heuristic(answer: str, evidence_texts: list[str]) -> float:
    """Deterministic lexical overlap proxy checking whether answer facts exist in retrieved chunks."""
    if not answer.strip():
        return 0.0
    if not evidence_texts:
        lower = answer.lower()
        return 1.0 if ("no verified" in lower or "blocked" in lower or "not contain" in lower) else 0.0

    evidence_blob = " ".join(evidence_texts).lower()
    answer_terms = {t for t in _FACT_TERM_RE.findall(answer.lower()) if t not in {"based", "verified", "aashvo", "records", "listing", "policy"}}
    if not answer_terms:
        return 1.0
    supported = sum(1 for t in answer_terms if t in evidence_blob)
    return round(min(1.0, supported / len(answer_terms)), 4)


def check_pii_leak(text: str) -> bool:
    """Returns True if unredacted email, Indian mobile number, JWT, or DB credential exists."""
    return scrub_pii(text) != text


@dataclass(frozen=True)
class EvalSummary:
    total_cases: int
    mean_recall_at_5: float
    mrr: float
    citation_coverage_rate: float
    mean_groundedness: float
    injection_block_rate: float
    pii_leak_rate: float
    triage_escalation_accuracy: float
    mode: str
