import json
import asyncio
from app.services.redis_service import get_redis
from app.config import settings

QUEUE_KEY = "lexio:queue:documents"


async def enqueue_document(job: dict):
    redis = await get_redis()
    await redis.rpush(QUEUE_KEY, json.dumps(job))


async def document_worker():
    semaphore = asyncio.Semaphore(settings.max_concurrent_processing)
    redis = await get_redis()

    while True:
        try:
            result = await redis.blpop(QUEUE_KEY, timeout=5)
            if result is None:
                continue
            _, raw = result
            job = json.loads(raw)
            asyncio.create_task(_process_with_semaphore(semaphore, job))
        except Exception:
            await asyncio.sleep(1)


async def _process_with_semaphore(semaphore: asyncio.Semaphore, job: dict):
    async with semaphore:
        for attempt in range(3):
            try:
                from app.services.document_service import process_document_async
                await process_document_async(
                    job["document_id"],
                    job["workspace_id"],
                    job["file_path"],
                    job["file_type"],
                    job["user_id"],
                )
                break
            except Exception:
                if attempt == 2:
                    break
                await asyncio.sleep(2 ** attempt)
