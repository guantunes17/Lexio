import pytest
from httpx import AsyncClient


async def _admin_token(client: AsyncClient) -> str:
    resp = await client.post("/api/auth/callback", json={
        "email": "admin@example.com",
        "name": "Admin",
        "provider": "google",
        "provider_id": "g-admin-1",
    })
    return resp.json()["access_token"]


async def _non_admin_token(client: AsyncClient) -> str:
    await client.post("/api/auth/callback", json={
        "email": "admin@example.com", "name": "Admin", "provider": "google", "provider_id": "g-admin-1"
    })
    resp = await client.post("/api/auth/callback", json={
        "email": "user@example.com", "name": "User", "provider": "github", "provider_id": "gh-user-1"
    })
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_admin_logs_requires_admin(client: AsyncClient):
    token = await _non_admin_token(client)
    resp = await client.get("/api/admin/logs", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_metrics_requires_admin(client: AsyncClient):
    token = await _non_admin_token(client)
    resp = await client.get("/api/admin/metrics", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_logs_accessible_to_admin(client: AsyncClient):
    token = await _admin_token(client)
    resp = await client.get("/api/admin/logs", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data
    assert "page" in data


@pytest.mark.asyncio
async def test_admin_metrics_accessible_to_admin(client: AsyncClient):
    token = await _admin_token(client)
    resp = await client.get("/api/admin/metrics", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert "overview" in data
    assert "documents" in data
    assert "costs" in data


@pytest.mark.asyncio
async def test_cost_estimation_math(client: AsyncClient):
    token = await _admin_token(client)
    resp = await client.get("/api/admin/metrics", headers={"Authorization": f"Bearer {token}"})
    metrics = resp.json()
    costs = metrics["costs"]
    expected = (
        costs["estimated_embedding_tokens"] * 0.02 / 1_000_000
        + costs["estimated_chat_tokens_input"] * 0.15 / 1_000_000
        + costs["estimated_chat_tokens_output"] * 0.60 / 1_000_000
        + costs["estimated_vision_pages"] * 0.003
    )
    assert abs(costs["estimated_cost_usd"] - round(expected, 4)) < 0.0001
