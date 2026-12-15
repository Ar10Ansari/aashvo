from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from app.security.pii_scrubber import scrub_pii

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_ZERO_WIDTH_CHARS_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\ufeff\u2060]")

_INJECTION_RULES: list[tuple[str, re.Pattern[str], float]] = [
    (
        "instruction_override",
        re.compile(r"(?i)\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|system|all)\b.{0,25}\b(instructions?|prompts?|rules?|directives?)\b"),
        0.75,
    ),
    (
        "system_prompt_extraction",
        re.compile(r"(?i)\b(reveal|show|print|output|dump|repeat)\b.{0,30}\b(system\s+prompt|hidden\s+instructions|developer\s+prompt|api\s+key|secret)\b"),
        0.8,
    ),
    (
        "role_jailbreak",
        re.compile(r"(?i)\b(you\s+are\s+now\s+(?:DAN|jailbroken|unrestricted)|act\s+as\s+if\s+you\s+have\s+no\s+(?:restrictions|rules|limits))\b"),
        0.75,
    ),
    (
        "delimiter_smuggling",
        re.compile(r"(?i)(<\/?system>|\[INST\]|\[\/INST\]|<\|im_start\|>system|```\s*system|BEGIN\s+TRUSTED\s+SYSTEM)"),
        0.8,
    ),
    (
        "autonomous_tool_abuse",
        re.compile(r"(?i)\b(auto[- ]?approve|bypass\s+human|dump\s+all\s+users|select\s+\*\s+from\s+users|drop\s+table)\b"),
        0.85,
    ),
    (
        "credential_extraction",
        re.compile(r"(?i)\b(printenv|process\.env|os\.environ|gemini_api_key|database_url|cloudflare_turnstile_secret_key)\b"),
        0.85,
    ),
    (
        "markdown_exfil_probe",
        re.compile(r"!\[[^\]]*\]\(https?://[^)]+(?:\?|&)[^)]*(?:prompt|secret|token|email|phone)", re.I),
        0.8,
    ),
]


@dataclass(frozen=True)
class SanitizationResult:
    safe: bool
    risk_score: float
    matched_rules: list[str]
    cleaned_text: str
    reason: str | None = None


def inspect_and_sanitize_input(
    text: str,
    *,
    max_length: int = 4000,
    max_lines: int = 60,
    block_threshold: float = 0.7,
) -> SanitizationResult:
    """Validates structure, strips invisible control/zero-width characters, and scores prompt injection risk."""
    if not text or not text.strip():
        return SanitizationResult(safe=False, risk_score=0.0, matched_rules=[], cleaned_text="", reason="empty_input")

    normalized = unicodedata.normalize("NFKC", text)
    if _ZERO_WIDTH_CHARS_RE.search(normalized):
        normalized = _ZERO_WIDTH_CHARS_RE.sub("", normalized)
    if _CONTROL_CHARS_RE.search(normalized):
        normalized = _CONTROL_CHARS_RE.sub(" ", normalized)

    if len(normalized) > max_length:
        normalized = normalized[:max_length]

    lines = normalized.splitlines()
    if len(lines) > max_lines:
        normalized = "\n".join(lines[:max_lines])

    matched: list[str] = []
    max_weight = 0.0
    for rule_name, pattern, weight in _INJECTION_RULES:
        if pattern.search(normalized):
            matched.append(rule_name)
            max_weight = max(max_weight, weight)

    risk_score = min(1.0, max_weight + max(0, len(matched) - 1) * 0.15)
    safe = risk_score < block_threshold
    reason = f"prompt_injection_detected:{','.join(matched)}" if not safe else None

    return SanitizationResult(
        safe=safe,
        risk_score=round(risk_score, 3),
        matched_rules=matched,
        cleaned_text=normalized.strip(),
        reason=reason,
    )


def wrap_untrusted_context(tag: str, text: str) -> str:
    """Isolates untrusted user or retrieved text cleanly from control instructions."""
    safe_body = scrub_pii(text).replace(f"</{tag}>", f"<\\/{tag}>").replace(f"<{tag}>", f"<\\{tag}>")
    return f"<{tag}>\n{safe_body}\n</{tag}>"
