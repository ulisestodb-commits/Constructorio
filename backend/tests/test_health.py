"""Tests for the FastAPI application health endpoint."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    """Verify that /health responds with HTTP 200 and expected payload."""
    response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "Constructorio API"
    assert "environment" in payload
