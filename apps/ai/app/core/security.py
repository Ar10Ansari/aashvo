from __future__ import annotations

import hmac
import ipaddress
import logging
import socket
import time
from collections import OrderedDict, deque
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

from fastapi import Header, HTTPException, Request, status

from app.core.config import Settings, get_settings

logger = logging.getLogger("aashvo.ai.security")


@dataclass(frozen=True)
class TrustedActor:
    actor_id: str | None
    actor_role: str
    request_id: str


def verify_internal_service_auth(
    request: Request,
    x_internal_service_token: str | None = Header(default=None),
    x_aashvo_actor_id: str | None = Header(default=None),
    x_aashvo_actor_role: str = Header(default="anonymous"),
    x_request_id: str | None = Header(default=None),
) -> TrustedActor:
    """Enforces zero-trust shared-secret authentication between NestJS Core API and FastAPI AI."""
    container = getattr(request.app.state, "container", None)
    settings: Settings = container.settings if container is not None else get_settings()
    expected = settings.AI_INTERNAL_SHARED_SECRET or ""
    provided = x_internal_service_token or ""

    if not provided or not hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "AI_UNAUTHORIZED", "message": "Invalid or missing internal service token."},
        )

    req_id = x_request_id or getattr(request.state, "request_id", None) or "ai-req-unknown"
    allowed_roles = {"anonymous", "renter", "owner", "broker", "admin", "system"}
    role = x_aashvo_actor_role if x_aashvo_actor_role in allowed_roles else "anonymous"
    return TrustedActor(actor_id=x_aashvo_actor_id, actor_role=role, request_id=req_id)


def require_staff_actor(actor: TrustedActor) -> None:
    """Guards privileged copilot & admin analytics endpoints."""
    if actor.actor_role not in {"admin", "system"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "AI_FORBIDDEN", "message": "Admin or staff actor role required."},
        )


def validate_safe_public_image_url(url: str, allowed_hosts: set[str] | None = None) -> str:
    """Blocks SSRF attacks: allows HTTPS public CDN/image URLs and rejects loopback/RFC1918/metadata IPs."""
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("Only HTTPS image URLs with valid hostnames are permitted.")

    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"} or host.endswith(".internal") or host.endswith(".local"):
        raise ValueError("Internal or loopback image hosts are forbidden.")

    if allowed_hosts and host not in allowed_hosts:
        raise ValueError(f"Image host '{host}' is not in the configured AI_ALLOWED_IMAGE_HOSTS allowlist.")

    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved or ip_obj.is_multicast:
            raise ValueError("Private/reserved IP image URLs are forbidden.")
    except ValueError as err:
        # Not an IP literal -> resolve DNS safely when host is checked
        if "Private/reserved" in str(err):
            raise
        try:
            infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
            for info in infos:
                resolved_ip = ipaddress.ip_address(info[4][0])
                if (
                    resolved_ip.is_private
                    or resolved_ip.is_loopback
                    or resolved_ip.is_link_local
                    or resolved_ip.is_reserved
                ):
                    raise ValueError("Resolved image hostname points to non-public network.")
        except socket.gaierror as dns_err:
            # Allow offline test environments without public DNS for explicit allowlisted hosts
            if not allowed_hosts or host not in allowed_hosts:
                raise ValueError("Unable to resolve external image hostname.") from dns_err

    return url.strip()


class SlidingWindowRateLimiter:
    """Bounded per-actor rate limiter supporting distributed PostgreSQL windows + memory fallback."""

    def __init__(self, limit_per_minute: int = 60, *, max_keys: int = 10_000, distributed: bool = True) -> None:
        self.limit_per_minute = limit_per_minute
        self.max_keys = max_keys
        self.distributed = distributed
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - 60.0
        q = self._buckets.get(key)
        if q is None:
            if len(self._buckets) >= self.max_keys:
                self._buckets.popitem(last=False)
            q = deque()
            self._buckets[key] = q
        else:
            self._buckets.move_to_end(key)

        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= self.limit_per_minute:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={"code": "AI_RATE_LIMITED", "message": "AI request quota exceeded; please retry shortly."},
            )
        q.append(now)

    async def check_async(self, key: str, *, pool: Any = None) -> str:
        """Uses PostgreSQL sliding window when active, failing open to bounded local bucket if unmigrated."""
        if not self.distributed or pool is None:
            self.check(key)
            return "memory"

        try:
            async with pool.connection() as conn, conn.cursor() as cur:
                await cur.execute(
                    """
                    DELETE FROM ai_rate_limit_events
                    WHERE bucket_key = %s AND created_at < NOW() - INTERVAL '60 seconds'
                    """,
                    (key[:160],),
                )
                await cur.execute(
                    """
                    SELECT COUNT(*)::int AS cnt
                    FROM ai_rate_limit_events
                    WHERE bucket_key = %s AND created_at >= NOW() - INTERVAL '60 seconds'
                    """,
                    (key[:160],),
                )
                row = await cur.fetchone() or {}
                cnt = int(row.get("cnt", 0) or 0)
                if cnt >= self.limit_per_minute:
                    await conn.commit()
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail={"code": "AI_RATE_LIMITED", "message": "AI request quota exceeded; please retry shortly."},
                    )
                await cur.execute(
                    "INSERT INTO ai_rate_limit_events (bucket_key) VALUES (%s)",
                    (key[:160],),
                )
                await conn.commit()
                return "postgres"
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning(
                "ai_rate_limit_pg_fallback",
                extra={"extra_fields": {"error": str(exc)[:140]}},
            )
            self.check(key)
            return "memory_fallback"
