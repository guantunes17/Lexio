import asyncio
from openai import AsyncOpenAI

from app.config import settings

client = AsyncOpenAI(api_key=settings.openai_api_key)


async def embed_chunks(chunks: list[dict]) -> list[dict]:
    if not chunks:
        return []

    texts = [c["chunk_text"] for c in chunks]
    batch_size = 100
    all_embeddings = []

    for i in range(0, len(texts), batch_size):
        batch = texts[i:i + batch_size]
        for attempt in range(3):
            try:
                response = await client.embeddings.create(model="text-embedding-3-small", input=batch)
                all_embeddings.extend([r.embedding for r in response.data])
                break
            except Exception as e:
                if attempt == 2:
                    raise
                await asyncio.sleep(2 ** attempt)

    return [{**chunk, "embedding": emb} for chunk, emb in zip(chunks, all_embeddings)]
