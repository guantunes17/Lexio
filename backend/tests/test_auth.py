import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_auth_callback_creates_user(client: AsyncClient):
    resp = await client.post("/api/auth/callback", json={
        "email": "test@example.com",
        "name": "Test User",
        "provider": "google",
        "provider_id": "google-123",
    })
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data["user"]["email"] == "test@example.com"
    assert data["user"]["is_admin"] is True  # first user becomes admin


@pytest.mark.asyncio
async def test_auth_callback_upserts_user(client: AsyncClient):
    await client.post("/api/auth/callback", json={
        "email": "test@example.com",
        "name": "Test User",
        "provider": "google",
        "provider_id": "google-123",
    })
    resp = await client.post("/api/auth/callback", json={
        "email": "test@example.com",
        "name": "Test User Updated",
        "provider": "google",
        "provider_id": "google-123",
    })
    assert resp.status_code == 200
    assert resp.json()["user"]["name"] == "Test User Updated"


@pytest.mark.asyncio
async def test_get_me_requires_auth(client: AsyncClient):
    resp = await client.get("/api/auth/me")
    assert resp.status_code == 403  # no bearer token


@pytest.mark.asyncio
async def test_get_me_with_valid_token(client: AsyncClient):
    login = await client.post("/api/auth/callback", json={
        "email": "test@example.com",
        "name": "Test",
        "provider": "github",
        "provider_id": "gh-456",
    })
    token = login.json()["access_token"]
    resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json()["email"] == "test@example.com"


@pytest.mark.asyncio
async def test_protected_endpoint_without_token(client: AsyncClient):
    resp = await client.get("/api/workspaces")
    assert resp.status_code == 403
