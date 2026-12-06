from __future__ import annotations

# Approximate public Google Gemini API pricing (USD per 1M tokens) used for telemetry estimation.
_MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    "gemini-2.0-flash": (0.10, 0.40),
    "gemini-embedding-001": (0.15, 0.0),
}


def estimate_gemini_cost_usd(
    model: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    embedding_tokens: int = 0,
) -> float:
    """Computes conservative USD telemetry estimate rounded to 6 decimal places."""
    key = model.lower().strip()
    in_rate, out_rate = _MODEL_PRICING_PER_1M.get(key, (0.15, 0.60))
    embed_rate, _ = _MODEL_PRICING_PER_1M["gemini-embedding-001"]

    cost = (
        (max(0, input_tokens) / 1_000_000.0) * in_rate
        + (max(0, output_tokens) / 1_000_000.0) * out_rate
        + (max(0, embedding_tokens) / 1_000_000.0) * embed_rate
    )
    return round(cost, 6)
