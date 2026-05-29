from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from app.database import get_db
from app.models.user import User
from app.schemas.user import OAuthCallbackRequest, TokenResponse, UserResponse
from app.services.auth_service import create_jwt, decode_jwt
from app.api.deps import get_current_user
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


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
        )
        db.add(user)

    await db.commit()
    await db.refresh(user)

    token = create_jwt(str(user.id))
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(current_user: User = Depends(get_current_user)):
    token = create_jwt(str(current_user.id))
    return TokenResponse(access_token=token, user=UserResponse.model_validate(current_user))
