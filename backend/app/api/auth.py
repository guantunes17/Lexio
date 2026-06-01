import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.user import User
from app.schemas.user import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    OAuthCallbackRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth_service import (
    create_jwt,
    decode_jwt,
    generate_secure_token,
    hash_password,
    token_expiry,
    verify_password,
)
from app.services import email_service
from app.api.deps import get_current_user
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


# ── OAuth callback ────────────────────────────────────────────────────────────

@router.post("/callback", response_model=TokenResponse)
async def oauth_callback(payload: OAuthCallbackRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).where(User.provider == payload.provider, User.provider_id == payload.provider_id)
    )
    user = result.scalar_one_or_none()

    if not user:
        result_by_email = await db.execute(select(User).where(User.email == payload.email))
        user = result_by_email.scalar_one_or_none()

    if user:
        user.name = payload.name
        user.avatar_url = payload.avatar_url
        user.updated_at = datetime.now(timezone.utc)
    else:
        result_count = await db.execute(select(User))
        is_first = len(result_count.scalars().all()) == 0
        is_admin = is_first or (settings.admin_email and payload.email == settings.admin_email)

        user = User(
            email=payload.email,
            name=payload.name,
            avatar_url=payload.avatar_url,
            provider=payload.provider,
            provider_id=payload.provider_id,
            is_admin=is_admin,
            email_verified=True,  # OAuth users are auto-verified
        )
        db.add(user)

    await db.commit()
    await db.refresh(user)

    token = create_jwt(str(user.id))
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


# ── Credentials: register ─────────────────────────────────────────────────────

@router.post("/register", response_model=MessageResponse, status_code=201)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    existing = result.scalar_one_or_none()

    if existing:
        if existing.provider != "credentials":
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists. Try signing in with Google or GitHub.",
            )
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    result_count = await db.execute(select(User))
    is_first = len(result_count.scalars().all()) == 0
    is_admin = is_first or (settings.admin_email and payload.email == settings.admin_email)

    verification_token = generate_secure_token()
    user = User(
        email=payload.email,
        name=payload.name,
        provider="credentials",
        provider_id=None,
        password_hash=hash_password(payload.password),
        email_verified=False,
        verification_token=verification_token,
        verification_token_expires=token_expiry(hours=24),
        is_admin=is_admin,
    )
    db.add(user)
    await db.commit()

    asyncio.create_task(
        email_service.send_verification_email(payload.email, payload.name, verification_token)
    )

    return MessageResponse(message="Account created. Please check your email to verify your account.")


# ── Credentials: verify email ─────────────────────────────────────────────────

@router.get("/verify", response_model=MessageResponse)
async def verify_email(token: str, db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(User).where(
            User.verification_token == token,
            User.verification_token_expires > now,
        )
    )
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=400, detail="This verification link is invalid or has expired.")

    user.email_verified = True
    user.verification_token = None
    user.verification_token_expires = None
    await db.commit()

    return MessageResponse(message="Email verified successfully.")


# ── Credentials: login ────────────────────────────────────────────────────────

@router.post("/login", response_model=TokenResponse)
async def login_credentials(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(User).where(User.email == payload.email, User.provider == "credentials")
    )
    user = result.scalar_one_or_none()

    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if not user.email_verified:
        raise HTTPException(
            status_code=403,
            detail="Please verify your email before logging in. Check your inbox or request a new verification email.",
        )

    token = create_jwt(str(user.id))
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


# ── Credentials: forgot password ──────────────────────────────────────────────

@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(payload: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    _SAFE_RESPONSE = MessageResponse(
        message="If an account exists with this email, you'll receive a password reset link."
    )

    result = await db.execute(
        select(User).where(User.email == payload.email, User.provider == "credentials")
    )
    user = result.scalar_one_or_none()

    if not user:
        return _SAFE_RESPONSE

    reset_token = generate_secure_token()
    user.reset_token = reset_token
    user.reset_token_expires = token_expiry(hours=1)
    await db.commit()

    asyncio.create_task(
        email_service.send_reset_email(payload.email, user.name, reset_token)
    )

    return _SAFE_RESPONSE


# ── Credentials: reset password ───────────────────────────────────────────────

@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(payload: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(User).where(
            User.reset_token == payload.token,
            User.reset_token_expires > now,
        )
    )
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=400, detail="This reset link is invalid or has expired.")

    user.password_hash = hash_password(payload.new_password)
    user.reset_token = None
    user.reset_token_expires = None
    await db.commit()

    return MessageResponse(message="Password reset successfully. You can now sign in.")


# ── Credentials: resend verification ─────────────────────────────────────────

@router.post("/resend-verification", response_model=MessageResponse)
async def resend_verification(payload: ResendVerificationRequest, db: AsyncSession = Depends(get_db)):
    _SAFE_RESPONSE = MessageResponse(
        message="If an unverified account exists with this email, a new verification email has been sent."
    )

    result = await db.execute(
        select(User).where(
            User.email == payload.email,
            User.provider == "credentials",
            User.email_verified == False,  # noqa: E712
        )
    )
    user = result.scalar_one_or_none()

    if not user:
        return _SAFE_RESPONSE

    verification_token = generate_secure_token()
    user.verification_token = verification_token
    user.verification_token_expires = token_expiry(hours=24)
    await db.commit()

    asyncio.create_task(
        email_service.send_verification_email(payload.email, user.name, verification_token)
    )

    return _SAFE_RESPONSE


# ── Session helpers ───────────────────────────────────────────────────────────

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(current_user: User = Depends(get_current_user)):
    token = create_jwt(str(current_user.id))
    return TokenResponse(access_token=token, user=UserResponse.model_validate(current_user))
