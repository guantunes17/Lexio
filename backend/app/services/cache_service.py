import hashlib
import json
from app.services.redis_service import get_redis

CACHE_TTL = 3600


def _cache_key(workspace_id: str, question: str) -> str:
    q_hash = hashlib.md5(question.lower().strip().encode()).hexdigest()
    return f"lexio:cache:{workspace_id}:{q_hash}"


async def get_cached_response(workspace_id: str, question: str) -> dict | None:
    redis = await get_redis()
    raw = await redis.get(_cache_key(workspace_id, question))
    if raw:
        return json.loads(raw)
    return None


async def set_cached_response(workspace_id: str, question: str, response: dict):
    redis = await get_redis()
    await redis.setex(_cache_key(workspace_id, question), CACHE_TTL, json.dumps(response))


async def invalidate_workspace_cache(workspace_id: str):
    redis = await get_redis()
    pattern = f"lexio:cache:{workspace_id}:*"
    keys = await redis.keys(pattern)
    if keys:
        await redis.delete(*keys)
