import time
from app.services.redis_service import get_redis

RATE_LIMITS = {
    "chat": (20, 60),
    "upload": (10, 60),
    "processing": (5, 60),
    "general": (60, 60),
}


def get_category(path: str) -> str:
    if "/conversations/" in path and "/messages" in path:
        return "chat"
    if "/documents" in path:
        return "upload"
    return "general"


async def check_rate_limit(user_id: str, category: str) -> tuple[bool, int, int, int]:
    limit, window = RATE_LIMITS.get(category, RATE_LIMITS["general"])
    redis = await get_redis()
    key = f"lexio:ratelimit:{user_id}:{category}"
    now = int(time.time())
    pipe = redis.pipeline()
    pipe.get(key)
    result = await pipe.execute()
    current = int(result[0] or 0)

    if current >= limit:
        ttl = await redis.ttl(key)
        return False, limit, 0, max(ttl, 0)

    pipe = redis.pipeline()
    pipe.incr(key)
    pipe.expire(key, window)
    await pipe.execute()
    new_count = current + 1
    return True, limit, limit - new_count, window
