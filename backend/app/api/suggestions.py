import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.services.workspace_service import get_workspace_or_404
from fastapi import HTTPException

router = APIRouter(prefix="/api/workspaces/{workspace_id}/suggestions", tags=["suggestions"])


@router.get("")
async def get_suggestions(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    from app.services.suggestion_service import generate_suggestions
    suggestions = await generate_suggestions(str(workspace_id), db)
    return {"suggestions": suggestions}
