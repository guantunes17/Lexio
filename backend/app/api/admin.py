import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_

from app.database import get_db
from app.models.user import User
from app.models.workspace import Workspace
from app.models.document import Document
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.log import Log
from app.api.deps import get_admin_user

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/logs")
async def get_logs(
    level: Optional[str] = Query(None),
    module: Optional[str] = Query(None),
    user_id: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    filters = []

    if level:
        levels = [l.strip().upper() for l in level.split(",")]
        filters.append(Log.level.in_(levels))
    if module:
        filters.append(Log.module == module)
    if user_id:
        filters.append(Log.user_id == uuid.UUID(user_id))
    if search:
        filters.append(Log.message.ilike(f"%{search}%"))
    if date_from:
        filters.append(Log.created_at >= datetime.fromisoformat(date_from))
    if date_to:
        filters.append(Log.created_at <= datetime.fromisoformat(date_to))

    base_query = select(Log).where(*filters) if filters else select(Log)
    count_query = select(func.count()).select_from(base_query.subquery())
    total = (await db.execute(count_query)).scalar_one()

    result = await db.execute(
        base_query.order_by(Log.created_at.desc()).offset((page - 1) * per_page).limit(per_page)
    )
    logs = result.scalars().all()

    user_ids = {l.user_id for l in logs if l.user_id}
    user_emails: dict = {}
    if user_ids:
        users_result = await db.execute(select(User).where(User.id.in_(user_ids)))
        user_emails = {u.id: u.email for u in users_result.scalars().all()}

    items = []
    for log in logs:
        items.append({
            "id": str(log.id),
            "level": log.level,
            "message": log.message,
            "module": log.module,
            "user_id": str(log.user_id) if log.user_id else None,
            "user_email": user_emails.get(log.user_id),
            "metadata": log.metadata_,
            "created_at": log.created_at.isoformat(),
        })

    return {
        "items": items,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page,
    }


@router.get("/metrics")
async def get_metrics(
    current_user: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    from app.services.redis_service import get_redis
    import json

    redis = await get_redis()
    cache_key = "lexio:admin:metrics"
    cached = await redis.get(cache_key)
    if cached:
        return json.loads(cached)

    now = datetime.now(timezone.utc)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    total_workspaces = (await db.execute(select(func.count(Workspace.id)))).scalar_one()
    total_documents = (await db.execute(select(func.count(Document.id)))).scalar_one()
    total_conversations = (await db.execute(select(func.count(Conversation.id)))).scalar_one()
    total_messages = (await db.execute(select(func.count(Message.id)))).scalar_one()

    docs_by_status_rows = (await db.execute(
        select(Document.status, func.count(Document.id)).group_by(Document.status)
    )).all()
    docs_by_type_rows = (await db.execute(
        select(Document.file_type, func.count(Document.id)).group_by(Document.file_type)
    )).all()
    vision_count = (await db.execute(
        select(func.count(Document.id)).where(Document.was_vision_processed == True)
    )).scalar_one()
    total_chunks = (await db.execute(select(func.sum(Document.chunk_count)))).scalar_one() or 0

    chat_today = (await db.execute(
        select(func.count(Message.id)).where(Message.role == "user", Message.created_at >= today)
    )).scalar_one()
    docs_today = (await db.execute(
        select(func.count(Document.id)).where(Document.created_at >= today)
    )).scalar_one()
    processed_today = (await db.execute(
        select(func.count(Document.id)).where(Document.status == "ready", Document.updated_at >= today)
    )).scalar_one()

    chat_7days = []
    docs_7days = []
    for i in range(6, -1, -1):
        day_start = today - timedelta(days=i)
        day_end = day_start + timedelta(days=1)
        chat_count = (await db.execute(
            select(func.count(Message.id)).where(
                Message.role == "user",
                Message.created_at >= day_start,
                Message.created_at < day_end,
            )
        )).scalar_one()
        doc_count = (await db.execute(
            select(func.count(Document.id)).where(
                Document.created_at >= day_start,
                Document.created_at < day_end,
            )
        )).scalar_one()
        date_str = day_start.strftime("%Y-%m-%d")
        chat_7days.append({"date": date_str, "count": chat_count})
        docs_7days.append({"date": date_str, "count": doc_count})

    emb_tokens = (await db.execute(select(func.sum(Message.tokens_input)))).scalar_one() or 0
    chat_input = (await db.execute(
        select(func.sum(Message.tokens_input)).where(Message.role == "assistant")
    )).scalar_one() or 0
    chat_output = (await db.execute(
        select(func.sum(Message.tokens_output)).where(Message.role == "assistant")
    )).scalar_one() or 0
    vision_pages = vision_count * 5

    cost = (
        emb_tokens * 0.02 / 1_000_000
        + chat_input * 0.15 / 1_000_000
        + chat_output * 0.60 / 1_000_000
        + vision_pages * 0.003
    )

    errors_24h = (await db.execute(
        select(func.count(Log.id)).where(Log.level == "ERROR", Log.created_at >= now - timedelta(hours=24))
    )).scalar_one()
    errors_7d = (await db.execute(
        select(func.count(Log.id)).where(Log.level == "ERROR", Log.created_at >= now - timedelta(days=7))
    )).scalar_one()
    recent_errors_result = await db.execute(
        select(Log).where(Log.level == "ERROR").order_by(Log.created_at.desc()).limit(5)
    )
    recent_errors = [
        {"message": e.message[:200], "module": e.module, "created_at": e.created_at.isoformat()}
        for e in recent_errors_result.scalars().all()
    ]

    metrics = {
        "overview": {
            "total_users": total_users,
            "total_workspaces": total_workspaces,
            "total_documents": total_documents,
            "total_conversations": total_conversations,
            "total_messages": total_messages,
        },
        "documents": {
            "by_status": {row[0]: row[1] for row in docs_by_status_rows},
            "by_type": {row[0]: row[1] for row in docs_by_type_rows},
            "vision_processed_count": vision_count,
            "total_chunks": total_chunks,
        },
        "usage_today": {
            "chat_queries": chat_today,
            "documents_uploaded": docs_today,
            "documents_processed": processed_today,
        },
        "usage_7_days": {
            "chat_queries_by_day": chat_7days,
            "documents_by_day": docs_7days,
        },
        "costs": {
            "estimated_embedding_tokens": emb_tokens,
            "estimated_chat_tokens_input": chat_input,
            "estimated_chat_tokens_output": chat_output,
            "estimated_vision_pages": vision_pages,
            "estimated_cost_usd": round(cost, 4),
        },
        "errors": {
            "last_24h": errors_24h,
            "last_7_days": errors_7d,
            "recent_errors": recent_errors,
        },
    }

    await redis.setex(cache_key, 300, json.dumps(metrics))
    return metrics
