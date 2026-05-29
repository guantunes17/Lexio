import asyncio
import traceback
import uuid
from datetime import datetime, timezone

from app.database import AsyncSessionLocal
from app.models.document import Document
from sqlalchemy import select


async def process_document_async(document_id: str, workspace_id: str, file_path: str, file_type: str, user_id: str):
    async with AsyncSessionLocal() as db:
        try:
            result = await db.execute(select(Document).where(Document.id == uuid.UUID(document_id)))
            doc = result.scalar_one_or_none()
            if not doc:
                return

            doc.status = "processing"
            doc.updated_at = datetime.now(timezone.utc)
            await db.commit()

            from app.services.extraction.base import extract_text
            from app.services.chunking_service import chunk_document
            from app.services.embedding_service import embed_chunks
            from app.services.qdrant_service import QdrantService

            pages = await extract_text(file_path, file_type)
            chunks = chunk_document(pages, document_id, doc.filename, file_type)
            chunks_with_embeddings = await embed_chunks(chunks)

            qdrant = QdrantService()
            await qdrant.upsert_chunks(workspace_id, chunks_with_embeddings)

            was_vision = any(p.get("is_scanned") for p in pages)
            doc.status = "ready"
            doc.chunk_count = len(chunks)
            doc.was_vision_processed = was_vision
            doc.updated_at = datetime.now(timezone.utc)
            await db.commit()

        except Exception as e:
            await db.rollback()
            result = await db.execute(select(Document).where(Document.id == uuid.UUID(document_id)))
            doc = result.scalar_one_or_none()
            if doc:
                doc.status = "failed"
                doc.processing_error = str(e)
                doc.updated_at = datetime.now(timezone.utc)
                await db.commit()
