from __future__ import annotations

import re
from typing import Any

_SENSITIVE_FIELD_KEYS = {
    "authorization",
    "cf_aig_authorization",
    "cookie",
    "password",
    "password_hash",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "api_key",
    "gemini_api_key",
    "cloudflare_ai_gateway_token",
    "cloudflare_turnstile_secret_key",
    "langfuse_secret_key",
    "x_internal_service_token",
    "database_url",
    "direct_url",
    "phone",
    "phone_number",
    "user_phone",
    "address_short",
}

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    # Secrets, connection URLs & tokens MUST run before generic numeric patterns so numbers inside keys stay matched.
    (re.compile(r"postgres(?:ql)?://[^\s\"']+", re.I), "[REDACTED_DB_URL]"),
    (re.compile(r"\bBearer\s+[A-Za-z0-9._\-]{12,}", re.I), "Bearer [REDACTED_TOKEN]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\b"), "[REDACTED_JWT]"),
    (re.compile(r"\bAIza[0-9A-Za-z\-_]{20,}\b"), "[REDACTED_GOOGLE_KEY]"),
    (re.compile(r"\b(?:sk|lf_sk|re)_[0-9A-Za-z\-_]{16,}\b"), "[REDACTED_SECRET_KEY]"),
    # Emails & UPI VPAs
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    (
        re.compile(
            r"\b[A-Za-z0-9._-]{2,}@(?:okaxis|okicici|okhdfcbank|oksbi|ybl|paytm|ibl|axl|apl|pingpay|upi)\b",
            re.I,
        ),
        "[REDACTED_UPI]",
    ),
    # Indian PAN numbers (e.g., ABCDE1234F)
    (re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"), "[REDACTED_PAN]"),
    # Aadhaar-like 12 digit spacing or continuous patterns (run before 10-digit phone pattern)
    (re.compile(r"(?<![A-Za-z0-9_])\d{4}[\s-]?\d{4}[\s-]?\d{4}\b"), "[REDACTED_ID]"),
    # Indian phone numbers (+91 / 10-digit mobile starting 6-9, not inside alphanumeric identifiers)
    (re.compile(r"(?<![A-Za-z0-9_])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b"), "[REDACTED_PHONE]"),
]


def scrub_pii(text: str) -> str:
    """Scrubs emails, mobile numbers, IDs, JWTs, API keys, and DB URLs from free text."""
    if not text:
        return ""
    cleaned = text
    for pattern, replacement in _PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    return cleaned


def scrub_dict_for_logging(data: Any) -> Any:
    """Recursively scrubs sensitive keys and PII strings before logging or telemetry export."""
    if isinstance(data, dict):
        sanitized: dict[str, Any] = {}
        for k, v in data.items():
            key_lower = str(k).lower().replace("-", "_")
            if key_lower in _SENSITIVE_FIELD_KEYS or any(
                frag in key_lower for frag in ("secret", "password", "token", "api_key")
            ):
                sanitized[str(k)] = "[REDACTED]"
            else:
                sanitized[str(k)] = scrub_dict_for_logging(v)
        return sanitized
    if isinstance(data, list):
        return [scrub_dict_for_logging(item) for item in data[:50]]
    if isinstance(data, str):
        return scrub_pii(data)
    return data
