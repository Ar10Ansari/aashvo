from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from app.core.config import Settings, get_settings
from app.security.pii_scrubber import scrub_dict_for_logging

if TYPE_CHECKING:
    from app.db.vector_store import VectorStore

logger = logging.getLogger("aashvo.ai.telemetry")


@dataclass
class TraceHandle:
    request_id: str
    feature: str
    trace_id: str
    user_id: str | None = None
    model: str = "deterministic-fallback"
    input_tokens: int = 0
    output_tokens: int = 0
    embedding_tokens: int = 0
    estimated_cost_usd: float = 0.0
    latency_ms: int = 0
    retrieval_ms: int | None = None
    generation_ms: int | None = None
    fallback_used: bool = False
    injection_blocked: bool = False
    status: str = "success"
    error_code: str | None = None
    spans: list[dict[str, Any]] = field(default_factory=list)

    def add_span(self, name: str, metadata: dict[str, Any] | None = None) -> None:
        self.spans.append(
            {
                "name": name,
                "metadata": scrub_dict_for_logging(metadata or {}),
            }
        )


class AiTelemetryRecorder:
    """Exports PII-masked traces to Langfuse v3 (when configured) and PostgreSQL ai_telemetry_logs."""

    def __init__(self, settings: Settings | None = None, store: VectorStore | None = None) -> None:
        self._settings = settings or get_settings()
        self._store = store
        self._langfuse: Any = None
        if self._settings.has_langfuse:
            try:
                from langfuse import Langfuse  # type: ignore[import-untyped]

                self._langfuse = Langfuse(
                    public_key=self._settings.LANGFUSE_PUBLIC_KEY,
                    secret_key=self._settings.LANGFUSE_SECRET_KEY,
                    host=self._settings.LANGFUSE_HOST,
                )
            except Exception as exc:
                logger.warning(
                    "langfuse_init_failed",
                    extra={"extra_fields": {"error": str(exc)[:160]}},
                )

    @asynccontextmanager
    async def trace(
        self,
        *,
        request_id: str,
        feature: str,
        user_id: str | None = None,
        input_payload: dict[str, Any] | None = None,
    ) -> AsyncIterator[TraceHandle]:
        trace_id = f"tr_{uuid.uuid4().hex[:16]}"
        handle = TraceHandle(
            request_id=request_id,
            feature=feature,
            trace_id=trace_id,
            user_id=user_id,
        )
        safe_input = scrub_dict_for_logging(input_payload or {})
        try:
            yield handle
        finally:
            await self._persist(handle, safe_input)

    async def _persist(self, handle: TraceHandle, safe_input: dict[str, Any]) -> None:
        logger.info(
            "ai_telemetry_event",
            extra={
                "extra_fields": {
                    "requestId": handle.request_id,
                    "traceId": handle.trace_id,
                    "feature": handle.feature,
                    "model": handle.model,
                    "latencyMs": handle.latency_ms,
                    "estimatedCostUsd": handle.estimated_cost_usd,
                    "fallbackUsed": handle.fallback_used,
                    "injectionBlocked": handle.injection_blocked,
                    "status": handle.status,
                }
            },
        )

        if self._langfuse is not None:
            try:
                start_cm = getattr(self._langfuse, "start_as_current_span", None)
                if callable(start_cm):
                    with start_cm(
                        name=f"aashvo.{handle.feature}",
                        input=safe_input,
                        metadata={
                            "promptVersion": self._settings.LANGFUSE_PROMPT_VERSION,
                            "requestId": handle.request_id,
                            "model": handle.model,
                            "fallbackUsed": handle.fallback_used,
                            "injectionBlocked": handle.injection_blocked,
                            "spans": handle.spans,
                        },
                    ):
                        update_trace = getattr(self._langfuse, "update_current_trace", None)
                        if callable(update_trace):
                            update_trace(
                                user_id=handle.user_id,
                                output={
                                    "status": handle.status,
                                    "latencyMs": handle.latency_ms,
                                    "estimatedCostUsd": handle.estimated_cost_usd,
                                },
                            )
                        get_tid = getattr(self._langfuse, "get_current_trace_id", None)
                        if callable(get_tid):
                            lf_tid = get_tid()
                            if lf_tid:
                                handle.trace_id = str(lf_tid)
                flush_fn = getattr(self._langfuse, "flush", None)
                if callable(flush_fn):
                    flush_fn()
            except Exception as exc:
                logger.warning(
                    "langfuse_export_failed",
                    extra={"extra_fields": {"error": str(exc)[:140]}},
                )

        if self._store is not None:
            try:
                await self._store.insert_telemetry_log(handle)
            except Exception as exc:
                logger.warning(
                    "telemetry_db_insert_failed",
                    extra={"extra_fields": {"error": str(exc)[:140]}},
                )
