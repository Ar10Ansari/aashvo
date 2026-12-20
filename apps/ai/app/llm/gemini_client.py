from __future__ import annotations

import asyncio
import hashlib
import logging
import math
import re
from dataclasses import dataclass
from typing import Any, TypeVar, cast

import httpx
from google import genai
from google.genai import types
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.security import validate_safe_public_image_url
from app.llm.pricing import estimate_gemini_cost_usd
from app.security.pii_scrubber import scrub_pii

logger = logging.getLogger("aashvo.ai.gemini")

TModel = TypeVar("TModel", bound=BaseModel)

_TOKEN_SPLIT_RE = re.compile(r"[a-z0-9]{2,}")


def l2_normalize(vector: list[float]) -> list[float]:
    """L2-normalizes truncated Matryoshka embeddings before cosine similarity storage/search."""
    norm = math.sqrt(sum(v * v for v in vector))
    if norm <= 1e-12:
        return vector
    return [round(v / norm, 7) for v in vector]


def deterministic_local_embedding(text: str, dim: int = 768) -> list[float]:
    """Offline feature-hashed L2-normalized embedding fallback for degraded mode & offline tests."""
    vec = [0.0] * dim
    cleaned = text.lower()
    tokens = _TOKEN_SPLIT_RE.findall(cleaned)
    if not tokens:
        vec[0] = 1.0
        return vec

    # Project both unigrams and bigrams so local semantic/keyword overlap degrades gracefully.
    grams = list(tokens) + [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    for idx, gram in enumerate(grams):
        digest = hashlib.blake2b(gram.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        weight = 1.2 if idx < len(tokens) else 0.8
        vec[bucket] += sign * weight
    return l2_normalize(vec)


@dataclass(frozen=True)
class EmbeddingCallResult:
    vectors: list[list[float]]
    model: str
    token_count: int
    fallback_used: bool
    estimated_cost_usd: float


@dataclass(frozen=True)
class GenerationCallResult[TModel: BaseModel]:
    parsed: TModel | None
    raw_text: str
    model: str
    input_tokens: int
    output_tokens: int
    fallback_used: bool
    estimated_cost_usd: float


class GeminiGateway:
    """Timeout-guarded Google GenAI client using google-genai SDK with safe degraded fallbacks."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self._client: genai.Client | None = None
        self._direct_client: genai.Client | None = None
        self._gateway_mode = "offline_fallback"
        if self._settings.has_live_gemini:
            if self._settings.has_cloudflare_ai_gateway:
                headers = (
                    {"cf-aig-authorization": f"Bearer {self._settings.CLOUDFLARE_AI_GATEWAY_TOKEN}"}
                    if self._settings.CLOUDFLARE_AI_GATEWAY_TOKEN
                    else None
                )
                self._client = genai.Client(
                    api_key=self._settings.GEMINI_API_KEY,
                    http_options=types.HttpOptions(
                        base_url=self._settings.CLOUDFLARE_AI_GATEWAY_BASE_URL,
                        headers=headers,
                    ),
                )
                self._gateway_mode = "cloudflare_ai_gateway"
                if self._settings.AI_GATEWAY_DIRECT_FALLBACK:
                    self._direct_client = genai.Client(api_key=self._settings.GEMINI_API_KEY)
            else:
                self._client = genai.Client(api_key=self._settings.GEMINI_API_KEY)
                self._gateway_mode = "direct_gemini"

    @property
    def is_live(self) -> bool:
        return self._client is not None

    @property
    def gateway_mode(self) -> str:
        return self._gateway_mode

    async def embed_texts(
        self,
        texts: list[str],
        *,
        task_type: str = "RETRIEVAL_DOCUMENT",
    ) -> EmbeddingCallResult:
        if not texts:
            return EmbeddingCallResult(
                vectors=[],
                model=self._settings.GEMINI_EMBEDDING_MODEL,
                token_count=0,
                fallback_used=False,
                estimated_cost_usd=0.0,
            )

        scrubbed = [scrub_pii(t)[:6000] for t in texts]
        approx_tokens = sum(max(1, len(t) // 4) for t in scrubbed)

        if self._client is None:
            vectors = [
                deterministic_local_embedding(t, self._settings.GEMINI_EMBEDDING_DIM)
                for t in scrubbed
            ]
            return EmbeddingCallResult(
                vectors=vectors,
                model=f"offline-hash-{self._settings.GEMINI_EMBEDDING_DIM}d",
                token_count=approx_tokens,
                fallback_used=True,
                estimated_cost_usd=0.0,
            )

        def _sync_embed(active_client: genai.Client) -> list[list[float]]:
            response = active_client.models.embed_content(
                model=self._settings.GEMINI_EMBEDDING_MODEL,
                contents=cast(Any, list(scrubbed)),
                config=types.EmbedContentConfig(
                    output_dimensionality=self._settings.GEMINI_EMBEDDING_DIM,
                    task_type=task_type,
                ),
            )
            embeddings = getattr(response, "embeddings", None) or []
            return [l2_normalize(list(item.values)) for item in embeddings]

        candidates: list[tuple[str, genai.Client]] = (
            [(self._gateway_mode, self._client), ("direct_gemini_fallback", self._direct_client)]
            if self._direct_client is not None
            else [(self._gateway_mode, self._client), (self._gateway_mode, self._client)]
        )
        for attempt, (route_label, active_client) in enumerate(candidates):
            try:
                vectors = await asyncio.wait_for(
                    asyncio.to_thread(_sync_embed, active_client),
                    timeout=self._settings.GEMINI_EMBED_TIMEOUT_SECONDS,
                )
                if len(vectors) == len(scrubbed):
                    return EmbeddingCallResult(
                        vectors=vectors,
                        model=self._settings.GEMINI_EMBEDDING_MODEL,
                        token_count=approx_tokens,
                        fallback_used=False,
                        estimated_cost_usd=estimate_gemini_cost_usd(
                            self._settings.GEMINI_EMBEDDING_MODEL,
                            embedding_tokens=approx_tokens,
                        ),
                    )
            except Exception as exc:
                logger.warning(
                    "gemini_embed_attempt_failed",
                    extra={
                        "extra_fields": {
                            "attempt": attempt + 1,
                            "route": route_label,
                            "error": scrub_pii(str(exc))[:180],
                        }
                    },
                )
                if attempt == 0:
                    await asyncio.sleep(0.35)

        vectors = [
            deterministic_local_embedding(t, self._settings.GEMINI_EMBEDDING_DIM)
            for t in scrubbed
        ]
        return EmbeddingCallResult(
            vectors=vectors,
            model=f"offline-hash-{self._settings.GEMINI_EMBEDDING_DIM}d",
            token_count=approx_tokens,
            fallback_used=True,
            estimated_cost_usd=0.0,
        )

    async def generate_structured(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        response_schema: type[TModel],
        model: str | None = None,
        temperature: float = 0.2,
    ) -> GenerationCallResult[TModel]:
        selected_model = model or self._settings.GEMINI_CHAT_MODEL
        if self._client is None:
            return GenerationCallResult(
                parsed=None,
                raw_text="",
                model="deterministic-fallback",
                input_tokens=0,
                output_tokens=0,
                fallback_used=True,
                estimated_cost_usd=0.0,
            )

        def _sync_generate(active_client: genai.Client) -> tuple[TModel | None, str, int, int]:
            response = active_client.models.generate_content(
                model=selected_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                    max_output_tokens=self._settings.AI_MAX_OUTPUT_TOKENS,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                ),
            )
            text = getattr(response, "text", "") or ""
            usage = getattr(response, "usage_metadata", None)
            in_tok = int(getattr(usage, "prompt_token_count", 0) or 0)
            out_tok = int(getattr(usage, "candidates_token_count", 0) or 0)
            parsed_obj = getattr(response, "parsed", None)
            if isinstance(parsed_obj, response_schema):
                return parsed_obj, text, in_tok, out_tok
            return response_schema.model_validate_json(text), text, in_tok, out_tok

        candidates: list[tuple[str, genai.Client]] = (
            [(self._gateway_mode, self._client), ("direct_gemini_fallback", self._direct_client)]
            if self._direct_client is not None
            else [(self._gateway_mode, self._client), (self._gateway_mode, self._client)]
        )
        for attempt, (route_label, active_client) in enumerate(candidates):
            try:
                parsed, raw_text, in_tok, out_tok = await asyncio.wait_for(
                    asyncio.to_thread(_sync_generate, active_client),
                    timeout=self._settings.GEMINI_TIMEOUT_SECONDS,
                )
                return GenerationCallResult(
                    parsed=parsed,
                    raw_text=raw_text,
                    model=selected_model,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    fallback_used=False,
                    estimated_cost_usd=estimate_gemini_cost_usd(
                        selected_model,
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                    ),
                )
            except Exception as exc:
                logger.warning(
                    "gemini_generate_attempt_failed",
                    extra={
                        "extra_fields": {
                            "attempt": attempt + 1,
                            "route": route_label,
                            "model": selected_model,
                            "error": scrub_pii(str(exc))[:180],
                        }
                    },
                )
                if attempt == 0:
                    await asyncio.sleep(0.4)

        return GenerationCallResult(
            parsed=None,
            raw_text="",
            model="deterministic-fallback",
            input_tokens=0,
            output_tokens=0,
            fallback_used=True,
            estimated_cost_usd=0.0,
        )

    async def analyze_image_url_structured(
        self,
        *,
        image_url: str,
        prompt: str,
        response_schema: type[TModel],
    ) -> GenerationCallResult[TModel]:
        """Safely validates & fetches an image from allowlisted hosts and sends bytes to Gemini vision."""
        safe_url = validate_safe_public_image_url(
            image_url,
            allowed_hosts=self._settings.allowed_image_hosts,
        )
        selected_model = self._settings.GEMINI_VISION_MODEL
        if self._client is None:
            return GenerationCallResult(
                parsed=None,
                raw_text="",
                model="deterministic-fallback",
                input_tokens=0,
                output_tokens=0,
                fallback_used=True,
                estimated_cost_usd=0.0,
            )

        try:
            async with httpx.AsyncClient(timeout=6.0, follow_redirects=False) as client:
                resp = await client.get(safe_url)
                resp.raise_for_status()
                content_type = resp.headers.get("content-type", "").split(";")[0].strip().lower()
                if content_type not in {"image/jpeg", "image/jpg", "image/png", "image/webp"}:
                    raise ValueError(f"Unsupported image content-type: {content_type}")
                raw_bytes = resp.content
                if len(raw_bytes) > self._settings.AI_MAX_IMAGE_BYTES:
                    raise ValueError("Image exceeds AI_MAX_IMAGE_BYTES limit.")
        except Exception as exc:
            logger.warning(
                "vision_image_fetch_blocked_or_failed",
                extra={"extra_fields": {"error": scrub_pii(str(exc))[:160]}},
            )
            return GenerationCallResult(
                parsed=None,
                raw_text="",
                model="deterministic-fallback",
                input_tokens=0,
                output_tokens=0,
                fallback_used=True,
                estimated_cost_usd=0.0,
            )

        def _sync_vision(active_client: genai.Client) -> tuple[TModel | None, str, int, int]:
            response = active_client.models.generate_content(
                model=selected_model,
                contents=cast(
                    Any,
                    [
                        types.Part.from_bytes(data=raw_bytes, mime_type=content_type),
                        prompt,
                    ],
                ),
                config=types.GenerateContentConfig(
                    temperature=0.1,
                    max_output_tokens=512,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                ),
            )
            text = getattr(response, "text", "") or ""
            usage = getattr(response, "usage_metadata", None)
            in_tok = int(getattr(usage, "prompt_token_count", 0) or 0)
            out_tok = int(getattr(usage, "candidates_token_count", 0) or 0)
            parsed_obj = getattr(response, "parsed", None)
            if isinstance(parsed_obj, response_schema):
                return parsed_obj, text, in_tok, out_tok
            return response_schema.model_validate_json(text), text, in_tok, out_tok

        vision_clients = (
            [self._client, self._direct_client]
            if self._direct_client is not None
            else [self._client]
        )
        for active_client in vision_clients:
            try:
                parsed, raw_text, in_tok, out_tok = await asyncio.wait_for(
                    asyncio.to_thread(_sync_vision, active_client),
                    timeout=self._settings.GEMINI_TIMEOUT_SECONDS,
                )
                return GenerationCallResult(
                    parsed=parsed,
                    raw_text=raw_text,
                    model=selected_model,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    fallback_used=False,
                    estimated_cost_usd=estimate_gemini_cost_usd(
                        selected_model,
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                    ),
                )
            except Exception as exc:
                logger.warning(
                    "gemini_vision_failed",
                    extra={"extra_fields": {"error": scrub_pii(str(exc))[:160]}},
                )
        return GenerationCallResult(
            parsed=None,
            raw_text="",
            model="deterministic-fallback",
            input_tokens=0,
            output_tokens=0,
            fallback_used=True,
            estimated_cost_usd=0.0,
        )


def get_gemini_gateway() -> GeminiGateway:
    return GeminiGateway(get_settings())
