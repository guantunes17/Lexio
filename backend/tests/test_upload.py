import io
import pytest
from httpx import AsyncClient


async def _get_token(client: AsyncClient) -> str:
    resp = await client.post("/api/auth/callback", json={
        "email": "uploader@example.com",
        "name": "Uploader",
        "provider": "google",
        "provider_id": "g-upload-1",
    })
    return resp.json()["access_token"]


async def _create_workspace(client: AsyncClient, token: str) -> str:
    resp = await client.post(
        "/api/workspaces",
        json={"name": "Upload Test WS"},
        headers={"Authorization": f"Bearer {token}"},
    )
    return resp.json()["id"]


@pytest.mark.asyncio
async def test_upload_valid_txt(client: AsyncClient):
    token = await _get_token(client)
    ws_id = await _create_workspace(client, token)
    content = b"Hello world, this is a test document."
    resp = await client.post(
        f"/api/workspaces/{ws_id}/documents",
        files=[("files", ("test.txt", io.BytesIO(content), "text/plain"))],
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201
    docs = resp.json()
    assert len(docs) == 1
    assert docs[0]["filename"] == "test.txt"
    assert docs[0]["status"] == "uploading"


@pytest.mark.asyncio
async def test_upload_invalid_type(client: AsyncClient):
    token = await _get_token(client)
    ws_id = await _create_workspace(client, token)
    resp = await client.post(
        f"/api/workspaces/{ws_id}/documents",
        files=[("files", ("test.exe", io.BytesIO(b"data"), "application/octet-stream"))],
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_list_documents(client: AsyncClient):
    token = await _get_token(client)
    ws_id = await _create_workspace(client, token)
    resp = await client.get(
        f"/api/workspaces/{ws_id}/documents",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
