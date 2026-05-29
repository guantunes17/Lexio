import uuid
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.models.user import User
from app.models.document import Document
from app.schemas.document import DocumentResponse
from app.api.deps import get_current_user
from app.services.workspace_service import get_workspace_or_404
from app.services.cache_service import invalidate_workspace_cache

router = APIRouter(prefix="/api/workspaces/{workspace_id}/documents", tags=["documents"])

ALLOWED_TYPES = {"application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain", "text/markdown", "text/csv"}
EXT_MAP = {"application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "text/plain": "txt", "text/markdown": "txt", "text/csv": "csv"}
MAX_FILE_SIZE = 25 * 1024 * 1024
MAX_DOCS_PER_WORKSPACE = 25


@router.post("", response_model=list[DocumentResponse], status_code=status.HTTP_201_CREATED)
async def upload_documents(
    workspace_id: uuid.UUID,
    files: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    current_count = (await db.execute(select(func.count()).where(Document.workspace_id == workspace_id))).scalar_one()
    if current_count + len(files) > MAX_DOCS_PER_WORKSPACE:
        raise HTTPException(status_code=400, detail=f"Workspace document limit ({MAX_DOCS_PER_WORKSPACE}) would be exceeded")

    from app.utils.file_utils import save_upload_file, validate_file
    from app.services.document_service import process_document_async
    import asyncio

    created = []
    for file in files:
        content_type, error = await validate_file(file)
        if error:
            raise HTTPException(status_code=400, detail=error)

        file_content = await file.read()
        if len(file_content) > MAX_FILE_SIZE:
            raise HTTPException(status_code=400, detail=f"{file.filename} exceeds 25MB limit")

        file_path = await save_upload_file(file_content, file.filename, str(current_user.id), str(workspace_id))
        file_type = EXT_MAP.get(content_type, "txt")

        doc = Document(
            workspace_id=workspace_id,
            filename=file.filename,
            file_type=file_type,
            file_size=len(file_content),
            file_path=file_path,
            status="uploading",
        )
        db.add(doc)
        await db.flush()
        created.append(doc)

    await db.commit()
    for doc in created:
        await db.refresh(doc)

    for doc in created:
        from app.services.queue_service import enqueue_document
        await enqueue_document({
            "document_id": str(doc.id),
            "workspace_id": str(workspace_id),
            "file_path": doc.file_path,
            "file_type": doc.file_type,
            "user_id": str(current_user.id),
        })

    return [DocumentResponse.model_validate(d) for d in created]


@router.get("", response_model=list[DocumentResponse])
async def list_documents(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    result = await db.execute(select(Document).where(Document.workspace_id == workspace_id).order_by(Document.created_at.desc()))
    return [DocumentResponse.model_validate(d) for d in result.scalars().all()]


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    workspace_id: uuid.UUID,
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    result = await db.execute(select(Document).where(Document.id == document_id, Document.workspace_id == workspace_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return DocumentResponse.model_validate(doc)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    workspace_id: uuid.UUID,
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    workspace = await get_workspace_or_404(workspace_id, current_user.id, db)
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    result = await db.execute(select(Document).where(Document.id == document_id, Document.workspace_id == workspace_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        from app.services.qdrant_service import QdrantService
        qdrant = QdrantService()
        await qdrant.delete_document_chunks(str(workspace_id), str(document_id))
    except Exception:
        pass

    import os
    if os.path.exists(doc.file_path):
        os.remove(doc.file_path)

    await db.delete(doc)
    await db.commit()
