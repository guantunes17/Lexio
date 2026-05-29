import sys
from loguru import logger
from app.config import settings


def setup_logging():
    logger.remove()
    logger.add(
        sys.stderr,
        level=settings.log_level,
        format="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | <level>{level}</level> | <cyan>{extra[request_id]}</cyan> | {name}:{function}:{line} | {message}",
    )
    logger.add(
        _db_sink,
        level="INFO",
        format="{message}",
        serialize=False,
    )
    return logger


_db_sink_buffer: list = []
_DB_BATCH_SIZE = 50


async def _flush_db_logs():
    global _db_sink_buffer
    if not _db_sink_buffer:
        return
    batch = _db_sink_buffer[:]
    _db_sink_buffer = []
    try:
        from app.database import AsyncSessionLocal
        from app.models.log import Log
        import uuid
        from datetime import datetime, timezone
        async with AsyncSessionLocal() as db:
            for entry in batch:
                log = Log(
                    level=entry["level"],
                    message=entry["message"],
                    module=entry.get("module", "general"),
                    user_id=entry.get("user_id"),
                    metadata_=entry.get("metadata"),
                    created_at=datetime.now(timezone.utc),
                )
                db.add(log)
            await db.commit()
    except Exception:
        pass


def _db_sink(message):
    record = message.record
    _db_sink_buffer.append({
        "level": record["level"].name,
        "message": record["message"],
        "module": record.get("extra", {}).get("module", "general"),
        "user_id": record.get("extra", {}).get("user_id"),
        "metadata": record.get("extra", {}).get("metadata"),
    })


app_logger = logger.bind(request_id="-")
