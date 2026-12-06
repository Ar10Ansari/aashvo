from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _test_client() -> tuple[TestClient, dict[str, str]]:
    settings = Settings(
        APP_ENV="test",
        DATABASE_URL=None,
        GEMINI_API_KEY=None,
        AI_INTERNAL_SHARED_SECRET="unit_test_shared_secret_token_32chars_min",
    )
    app = create_app(settings_override=settings)
    headers = {
        "X-Internal-Service-Token": "unit_test_shared_secret_token_32chars_min",
        "X-Aashvo-Actor-Id": "00000000-0000-0000-0000-000000000001",
        "X-Aashvo-Actor-Role": "admin",
        "X-Request-ID": "test-req-123",
    }
    return TestClient(app), headers


def test_health_and_internal_auth_boundaries() -> None:
    client, headers = _test_client()
    with client:
        live = client.get("/health/live")
        assert live.status_code == 200
        assert live.json()["status"] == "alive"

        ready = client.get("/health/ready")
        assert ready.status_code == 200
        assert ready.json()["mode"] == "degraded_fallback"

        # Missing internal service token -> 401
        unauth = client.post("/internal/v1/search", json={"query": "room in gurugram"})
        assert unauth.status_code == 401

        # Non-staff role cannot invoke staff copilot -> 403
        renter_headers = {**headers, "X-Aashvo-Actor-Role": "renter"}
        forbidden = client.post(
            "/internal/v1/support/copilot",
            headers=renter_headers,
            json={
                "ticketId": "11111111-1111-1111-1111-111111111111",
                "ticketNumber": "ASH-1",
                "category": "general",
                "subject": "Help",
                "description": "Cannot upload photo",
            },
        )
        assert forbidden.status_code == 403


def test_end_to_end_ai_pipeline_endpoints() -> None:
    client, headers = _test_client()
    with client:
        ingest_resp = client.post(
            "/internal/v1/ingest",
            headers=headers,
            json={
                "properties": [
                    {
                        "id": "prop-api-1",
                        "title": "Quiet 1RK Studio near Huda Metro",
                        "description": "Direct owner zero brokerage studio with WiFi and balcony.",
                        "locality": "Sector 29",
                        "city": "Gurugram",
                        "rentAmount": 16000,
                        "amenities": ["WiFi", "Balcony"],
                    }
                ]
            },
        )
        assert ingest_resp.status_code == 200
        assert ingest_resp.json()["indexedChunks"] == 1

        search_resp = client.post(
            "/internal/v1/search",
            headers=headers,
            json={"query": "Studio near Huda Metro Gurugram zero brokerage", "city": "Gurugram"},
        )
        assert search_resp.status_code == 200
        body = search_resp.json()
        assert body["grounded"] is True
        assert "prop-api-1" in body["matchedPropertyIds"]
        assert body["traceId"]

        listing_resp = client.post(
            "/internal/v1/listings/analyze",
            headers=headers,
            json={
                "rawNotes": "Semi furnished 2BHK near Koramangala Bengaluru rent 26000 deposit 50000 with parking",
                "cityHint": "Bengaluru",
            },
        )
        assert listing_resp.status_code == 200
        assert listing_resp.json()["status"] == "pending_approval"
        assert listing_resp.json()["extracted"]["rentAmount"] == 26000.0

        metrics_resp = client.get("/internal/v1/metrics/overview", headers=headers)
        assert metrics_resp.status_code == 200
        m_json = metrics_resp.json()
        assert m_json["telemetry"]["totalRequests"] >= 2
        assert m_json["evaluation"]["passedGate"] is True
