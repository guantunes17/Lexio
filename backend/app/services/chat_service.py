import json
import uuid
from datetime import datetime, timezone
from typing import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.conversation import Conversation
from app.models.message import Message
from app.database import AsyncSessionLocal


async def stream_chat_response(
    content: str,
    workspace_id: str,
    conversation_id: str,
    user_id: str,
    db: AsyncSession,
) -> AsyncGenerator[bytes, None]:
    from app.services.rag_service import run_rag_pipeline

    async for chunk in run_rag_pipeline(content, workspace_id, conversation_id, db):
        yield chunk
