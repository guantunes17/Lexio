import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.models.user import User
from app.models.workspace import Workspace
from app.models.document import Document
from app.models.conversation import Conversation
from app.schemas.workspace import WorkspaceCreate, WorkspaceUpdate, WorkspaceResponse
from app.api.deps import get_current_user
from app.services.workspace_service import get_workspace_or_404

router = APIRouter(prefix="/api/workspaces", tags=["workspaces"])


async def _build_response(workspace: Workspace, db: AsyncSession) -> WorkspaceResponse:
    doc_count = (await db.execute(select(func.count()).where(Document.workspace_id == workspace.id))).scalar_one()
    conv_count = (await db.execute(select(func.count()).where(Conversation.workspace_id == workspace.id))).scalar_one()
    data = WorkspaceResponse.model_validate(workspace)
    data.document_count = doc_count
    data.conversation_count = conv_count
    return data


@router.post("", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    body: WorkspaceCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = Workspace(name=body.name, description=body.description, user_id=current_user.id)
    db.add(workspace)
    await db.commit()
    await db.refresh(workspace)
    return await _build_response(workspace, db)


@router.get("", response_model=list[WorkspaceResponse])
async def list_workspaces(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Workspace).where(Workspace.user_id == current_user.id).order_by(Workspace.updated_at.desc())
    )
    workspaces = result.scalars().all()
    return [await _build_response(w, db) for w in workspaces]


@router.get("/{workspace_id}", response_model=WorkspaceResponse)
async def get_workspace(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return await _build_response(workspace, db)


@router.put("/{workspace_id}", response_model=WorkspaceResponse)
async def update_workspace(
    workspace_id: uuid.UUID,
    body: WorkspaceUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    if body.name is not None:
        workspace.name = body.name
    if body.description is not None:
        workspace.description = body.description
    workspace.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(workspace)
    return await _build_response(workspace, db)


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    try:
        from app.services.qdrant_service import QdrantService
        qdrant = QdrantService()
        await qdrant.delete_collection(str(workspace_id))
    except Exception:
        pass

    await db.delete(workspace)
    await db.commit()
