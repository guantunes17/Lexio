import pytest
from httpx import AsyncClient


async def _setup(client: AsyncClient):
    login = await client.post("/api/auth/callback", json={
        "email": "chatter@example.com", "name": "Chatter", "provider": "google", "provider_id": "g-chat-1"
    })
    token = login.json()["access_token"]
    ws = await client.post("/api/workspaces", json={"name": "Chat WS"}, headers={"Authorization": f"Bearer {token}"})
    return token, ws.json()["id"]


@pytest.mark.asyncio
async def test_create_conversation(client: AsyncClient):
    token, ws_id = await _setup(client)
    resp = await client.post(
        f"/api/workspaces/{ws_id}/conversations",
        json={},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "id" in data
    assert data["workspace_id"] == ws_id


@pytest.mark.asyncio
async def test_list_conversations(client: AsyncClient):
    token, ws_id = await _setup(client)
    await client.post(f"/api/workspaces/{ws_id}/conversations", json={}, headers={"Authorization": f"Bearer {token}"})
    resp = await client.get(f"/api/workspaces/{ws_id}/conversations", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1


@pytest.mark.asyncio
async def test_delete_conversation(client: AsyncClient):
    token, ws_id = await _setup(client)
    create = await client.post(f"/api/workspaces/{ws_id}/conversations", json={}, headers={"Authorization": f"Bearer {token}"})
    conv_id = create.json()["id"]
    resp = await client.delete(f"/api/workspaces/{ws_id}/conversations/{conv_id}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 204
