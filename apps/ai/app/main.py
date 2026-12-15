from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, Request

from app.agents.support_copilot import SupportCopilotAgent
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging
from app.core.security import (
    SlidingWindowRateLimiter,
    TrustedActor,
    require_staff_actor,
    verify_internal_service_auth,
)
from app.db.vector_store import VectorStore
from app.evals.run_eval import run_benchmark_suite
from app.llm.gemini_client import GeminiGateway
from app.observability.tracer import AiTelemetryRecorder
from app.schemas.ai_contracts import (
    AiListingAnalyzeRequest,
    AiListingAnalyzeResponse,
    AiSearchRequest,
    AiSearchResponse,
    IngestRequest,
    IngestResponse,
    SupportCopilotRequest,
    SupportCopilotResponse,
)
from app.services.ingestion_service import IngestionService
from app.services.listing_intelligence import ListingIntelligenceService
from app.services.rag_service import RagSearchService

logger = logging.getLogger("aashvo.ai.main")


class ServiceContainer:
    """Wires explicit service dependencies for clean lifespan management & FastAPI testing."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.store = VectorStore(settings.DATABASE_URL)
        self.gateway = GeminiGateway(settings)
        self.telemetry = AiTelemetryRecorder(settings, store=self.store)
        self.ingestion = IngestionService(store=self.store, gateway=self.gateway)
        self.rag = RagSearchService(
            store=self.store,
            gateway=self.gateway,
            telemetry=self.telemetry,
            settings=settings,
        )
        self.listing = ListingIntelligenceService(
            store=self.store,
            gateway=self.gateway,
            telemetry=self.telemetry,
            settings=settings,
        )
        self.copilot = SupportCopilotAgent(
            store=self.store,
            gateway=self.gateway,
            telemetry=self.telemetry,
            durable_checkpointing=settings.AI_DURABLE_CHECKPOINTER_ENABLED,
        )
        self.rate_limiter = SlidingWindowRateLimiter(
            settings.AI_RATE_LIMIT_PER_MINUTE,
            distributed=settings.AI_DISTRIBUTED_RATE_LIMIT_ENABLED,
        )
        self.latest_eval_summary: dict[str, Any] | None = None


def create_app(settings_override: Settings | None = None) -> FastAPI:
    settings = settings_override or get_settings()
    configure_logging(settings.LOG_LEVEL)
    container = ServiceContainer(settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        await container.store.startup()
        try:
            await container.ingestion.ensure_default_policies()
        except Exception as exc:
            logger.warning(
                "startup_policy_seed_skipped",
                extra={"extra_fields": {"error": str(exc)[:180]}},
            )
        yield
        await container.store.shutdown()

    app = FastAPI(
        title="Aashvo AI Microservice",
        version="1.0.0",
        docs_url="/internal/docs" if settings.APP_ENV != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    app.state.container = container

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next: Any) -> Any:
        req_id = request.headers.get("x-request-id") or f"ai-{uuid.uuid4().hex[:12]}"
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        return response

    @app.get("/health/live")
    async def health_live() -> dict[str, str]:
        return {"status": "alive", "service": "aashvo-ai"}

    @app.get("/health/ready")
    async def health_ready() -> dict[str, Any]:
        store_status = await container.store.health_check()
        return {
            "status": "ready",
            "mode": "live_gemini" if container.gateway.is_live else "degraded_fallback",
            "gatewayMode": container.gateway.gateway_mode,
            "cloudflareAiGatewayConfigured": settings.has_cloudflare_ai_gateway,
            "geminiConfigured": container.gateway.is_live,
            "langfuseConfigured": settings.has_langfuse,
            "durableCheckpointer": settings.AI_DURABLE_CHECKPOINTER_ENABLED,
            "distributedRateLimiter": settings.AI_DISTRIBUTED_RATE_LIMIT_ENABLED,
            "store": store_status,
        }

    @app.post("/internal/v1/ingest", response_model=IngestResponse)
    async def ingest_knowledge(
        payload: IngestRequest,
        actor: TrustedActor = Depends(verify_internal_service_auth),
    ) -> IngestResponse:
        require_staff_actor(actor)
        return await container.ingestion.ingest(payload)

    @app.post("/internal/v1/search", response_model=AiSearchResponse)
    async def search_rag(
        payload: AiSearchRequest,
        actor: TrustedActor = Depends(verify_internal_service_auth),
    ) -> AiSearchResponse:
        await container.rate_limiter.check_async(
            f"search:{actor.actor_id or actor.actor_role}",
            pool=container.store.pool,
        )
        return await container.rag.search(payload, actor)

    @app.post("/internal/v1/listings/analyze", response_model=AiListingAnalyzeResponse)
    async def analyze_listing(
        payload: AiListingAnalyzeRequest,
        actor: TrustedActor = Depends(verify_internal_service_auth),
    ) -> AiListingAnalyzeResponse:
        await container.rate_limiter.check_async(
            f"listing:{actor.actor_id or actor.actor_role}",
            pool=container.store.pool,
        )
        return await container.listing.analyze(payload, actor)

    @app.post("/internal/v1/support/copilot", response_model=SupportCopilotResponse)
    async def run_support_copilot(
        payload: SupportCopilotRequest,
        actor: TrustedActor = Depends(verify_internal_service_auth),
    ) -> SupportCopilotResponse:
        require_staff_actor(actor)
        await container.rate_limiter.check_async(
            f"copilot:{actor.actor_id or 'staff'}",
            pool=container.store.pool,
        )
        return await container.copilot.run(payload, actor)

    @app.get("/internal/v1/metrics/overview")
    async def metrics_overview(
        run_eval: bool = False,
        actor: TrustedActor = Depends(verify_internal_service_auth),
    ) -> dict[str, Any]:
        require_staff_actor(actor)
        db_metrics = await container.store.get_metrics_overview()
        if run_eval or container.latest_eval_summary is None:
            eval_report = await run_benchmark_suite(settings=settings)
            container.latest_eval_summary = eval_report["summary"]
        return {
            "telemetry": db_metrics,
            "evaluation": container.latest_eval_summary,
            "geminiConfigured": container.gateway.is_live,
            "langfuseConfigured": settings.has_langfuse,
        }

    return app


app = create_app()
