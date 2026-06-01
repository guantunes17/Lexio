import pytest
from httpx import AsyncClient


# ── OAuth callback ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_oauth_callback_creates_user(client: AsyncClient):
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
async def test_oauth_callback_upserts_user(client: AsyncClient):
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


# ── Me / Refresh ──────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_get_me_requires_auth(client: AsyncClient):
    resp = await client.get("/api/auth/me")
    assert resp.status_code == 403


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


# ── Register ──────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_register_creates_unverified_user(client: AsyncClient):
    resp = await client.post("/api/auth/register", json={
        "email": "newuser@example.com",
        "name": "New User",
        "password": "SecurePass1",
    })
    assert resp.status_code == 201
    assert "check your email" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_register_duplicate_email(client: AsyncClient):
    payload = {"email": "dup@example.com", "name": "Dup", "password": "SecurePass1"}
    await client.post("/api/auth/register", json=payload)
    resp = await client.post("/api/auth/register", json=payload)
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_register_weak_password(client: AsyncClient):
    resp = await client.post("/api/auth/register", json={
        "email": "weak@example.com",
        "name": "Weak",
        "password": "short",
    })
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_password_missing_uppercase(client: AsyncClient):
    resp = await client.post("/api/auth/register", json={
        "email": "weak2@example.com",
        "name": "Weak2",
        "password": "lowercase1",
    })
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_oauth_email_conflict(client: AsyncClient):
    await client.post("/api/auth/callback", json={
        "email": "oauth@example.com",
        "name": "OAuth User",
        "provider": "google",
        "provider_id": "google-789",
    })
    resp = await client.post("/api/auth/register", json={
        "email": "oauth@example.com",
        "name": "Credentials User",
        "password": "SecurePass1",
    })
    assert resp.status_code == 409
    assert "google" in resp.json()["detail"].lower() or "github" in resp.json()["detail"].lower()


# ── Login (credentials) ───────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_unverified_user_cannot_login(client: AsyncClient):
    await client.post("/api/auth/register", json={
        "email": "unverified@example.com",
        "name": "Unverified",
        "password": "SecurePass1",
    })
    resp = await client.post("/api/auth/login", json={
        "email": "unverified@example.com",
        "password": "SecurePass1",
    })
    assert resp.status_code == 403
    assert "verify" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient):
    await client.post("/api/auth/register", json={
        "email": "wrongpw@example.com",
        "name": "WrongPW",
        "password": "SecurePass1",
    })
    resp = await client.post("/api/auth/login", json={
        "email": "wrongpw@example.com",
        "password": "WrongPass9",
    })
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_login_nonexistent_user(client: AsyncClient):
    resp = await client.post("/api/auth/login", json={
        "email": "ghost@example.com",
        "password": "SecurePass1",
    })
    assert resp.status_code == 401


# ── Email verification ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_verify_with_invalid_token(client: AsyncClient):
    resp = await client.get("/api/auth/verify?token=totally-invalid-token")
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_verified_user_can_login(client: AsyncClient, db_session):
    from sqlalchemy import select
    from app.models.user import User

    await client.post("/api/auth/register", json={
        "email": "verified@example.com",
        "name": "Verified",
        "password": "SecurePass1",
    })

    # Manually verify the user via the test db_session (simulates clicking the email link)
    result = await db_session.execute(select(User).where(User.email == "verified@example.com"))
    user = result.scalar_one()
    user.email_verified = True
    user.verification_token = None
    user.verification_token_expires = None
    await db_session.commit()

    resp = await client.post("/api/auth/login", json={
        "email": "verified@example.com",
        "password": "SecurePass1",
    })
    assert resp.status_code == 200
    assert "access_token" in resp.json()


# ── Forgot / Reset password ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_forgot_password_safe_response_for_unknown_email(client: AsyncClient):
    resp = await client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert resp.status_code == 200
    assert "if an account" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_reset_password_invalid_token(client: AsyncClient):
    resp = await client.post("/api/auth/reset-password", json={
        "token": "bad-token",
        "new_password": "NewSecure1",
    })
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_reset_password_weak_new_password(client: AsyncClient):
    resp = await client.post("/api/auth/reset-password", json={
        "token": "any-token",
        "new_password": "weak",
    })
    assert resp.status_code == 422


# ── Password hashing ──────────────────────────────────────────────────────────

def test_password_hashing():
    from app.services.auth_service import hash_password, verify_password
    hashed = hash_password("MySecret1")
    assert hashed != "MySecret1"
    assert verify_password("MySecret1", hashed)
    assert not verify_password("WrongPass", hashed)


def test_generate_secure_token():
    from app.services.auth_service import generate_secure_token
    t1, t2 = generate_secure_token(), generate_secure_token()
    assert len(t1) >= 32
    assert t1 != t2
