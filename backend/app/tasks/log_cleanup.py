import asyncio
from datetime import datetime, timezone, timedelta
from sqlalchemy import delete

from app.database import AsyncSessionLocal
from app.models.log import Log


async def cleanup_old_logs():
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    async with AsyncSessionLocal() as db:
        result = await db.execute(delete(Log).where(Log.created_at < cutoff))
        await db.commit()
        return result.rowcount


async def schedule_log_cleanup():
    while True:
        await cleanup_old_logs()
        await asyncio.sleep(86400)
