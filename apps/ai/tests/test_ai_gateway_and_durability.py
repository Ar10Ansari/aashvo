from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.security import SlidingWindowRateLimiter
from app.db.pg_checkpoint import PostgresJsonCheckpointSaver
from app.db.vector_store import VectorStore
from app.llm.gemini_client import GeminiGateway


class _ProbeSchema(BaseModel):
    answer: str


def test_cloudflare_ai_gateway_settings_fail_closed() -> None:
    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="test",
            CLOUDFLARE_AI_GATEWAY_ENABLED=True,
            CLOUDFLARE_AI_GATEWAY_BASE_URL=None,
        )

    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="test",
            CLOUDFLARE_AI_GATEWAY_ENABLED=True,
            CLOUDFLARE_AI_GATEWAY_BASE_URL="http://gateway.ai.cloudflare.com/v1/acc/gw/google-ai-studio",
        )

    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="test",
            CLOUDFLARE_AI_GATEWAY_ENABLED=True,
            CLOUDFLARE_AI_GATEWAY_BASE_URL="https://localhost/google-ai-studio",
        )

    ok = Settings(
        APP_ENV="test",
        CLOUDFLARE_AI_GATEWAY_ENABLED=True,
        CLOUDFLARE_AI_GATEWAY_BASE_URL="https://gateway.ai.cloudflare.com/v1/acc123/aashvo-gw/google-ai-studio/",
        CLOUDFLARE_AI_GATEWAY_TOKEN="cf_tok_live_sample_value",
    )
    assert ok.has_cloudflare_ai_gateway is True
    assert ok.CLOUDFLARE_AI_GATEWAY_BASE_URL == "https://gateway.ai.cloudflare.com/v1/acc123/aashvo-gw/google-ai-studio"


def test_gemini_gateway_wires_cloudflare_http_options_and_optional_fallback() -> None:
    settings = Settings(
        APP_ENV="test",
        GEMINI_API_KEY="AIzaRealLookingSyntheticTestKey000001",
        CLOUDFLARE_AI_GATEWAY_ENABLED=True,
        CLOUDFLARE_AI_GATEWAY_BASE_URL="https://gateway.ai.cloudflare.com/v1/acc123/aashvo-gw/google-ai-studio",
        CLOUDFLARE_AI_GATEWAY_TOKEN="cf_gw_token_test_123",
        AI_GATEWAY_DIRECT_FALLBACK=False,
    )
    with patch("app.llm.gemini_client.genai.Client") as mock_client_cls:
        gw = GeminiGateway(settings)
        assert gw.gateway_mode == "cloudflare_ai_gateway"
        assert gw.is_live is True
        assert mock_client_cls.call_count == 1
        _, kwargs = mock_client_cls.call_args
        assert kwargs["api_key"] == "AIzaRealLookingSyntheticTestKey000001"
        assert kwargs["http_options"].base_url == "https://gateway.ai.cloudflare.com/v1/acc123/aashvo-gw/google-ai-studio"
        assert kwargs["http_options"].headers == {"cf-aig-authorization": "Bearer cf_gw_token_test_123"}


@pytest.mark.asyncio
async def test_gateway_single_fallback_path_without_duplicate_retries() -> None:
    settings = Settings(
        APP_ENV="test",
        GEMINI_API_KEY="AIzaRealLookingSyntheticTestKey000002",
        CLOUDFLARE_AI_GATEWAY_ENABLED=True,
        CLOUDFLARE_AI_GATEWAY_BASE_URL="https://gateway.ai.cloudflare.com/v1/acc123/aashvo-gw/google-ai-studio",
        AI_GATEWAY_DIRECT_FALLBACK=True,
    )
    primary_client = MagicMock()
    primary_client.models.generate_content.side_effect = RuntimeError("gateway 502")
    direct_client = MagicMock()
    fake_resp = MagicMock()
    fake_resp.text = '{"answer": "ok-direct"}'
    fake_resp.parsed = _ProbeSchema(answer="ok-direct")
    fake_resp.usage_metadata = None
    direct_client.models.generate_content.return_value = fake_resp

    with patch("app.llm.gemini_client.genai.Client", side_effect=[primary_client, direct_client]):
        gw = GeminiGateway(settings)
        res = await gw.generate_structured(
            system_instruction="test",
            user_prompt="hello",
            response_schema=_ProbeSchema,
        )
        assert primary_client.models.generate_content.call_count == 1
        assert direct_client.models.generate_content.call_count == 1
        assert res.fallback_used is False
        assert res.parsed is not None
        assert res.parsed.answer == "ok-direct"


@pytest.mark.asyncio
async def test_async_rate_limiter_and_checkpoint_fallback_parity() -> None:
    limiter = SlidingWindowRateLimiter(limit_per_minute=2, distributed=True)
    mode1 = await limiter.check_async("search:user-1", pool=None)
    assert mode1 == "memory"

    store = VectorStore(None)
    saver = PostgresJsonCheckpointSaver(store=store, enabled=True)
    assert saver.mode == "memory"
