import uuid
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete

from app.models.workspace import Workspace
from app.models.document import Document
from app.models.conversation import Conversation


async def get_workspace_or_404(workspace_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession) -> Workspace:
    result = await db.execute(
        select(Workspace).where(Workspace.id == workspace_id, Workspace.user_id == user_id)
    )
    workspace = result.scalar_one_or_none()
    return workspace


async def get_workspace_counts(workspace_id: uuid.UUID, db: AsyncSession) -> dict:
    doc_count = await db.execute(select(func.count()).where(Document.workspace_id == workspace_id))
    conv_count = await db.execute(select(func.count()).where(Conversation.workspace_id == workspace_id))
    return {
        "document_count": doc_count.scalar_one(),
        "conversation_count": conv_count.scalar_one(),
    }
