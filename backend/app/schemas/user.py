import uuid
from datetime import datetime
from pydantic import BaseModel, EmailStr


class OAuthCallbackRequest(BaseModel):
    email: str
    name: str
    avatar_url: str | None = None
    provider: str
    provider_id: str


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    name: str
    avatar_url: str | None
    provider: str
    is_admin: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
