import json
from openai import AsyncOpenAI
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.config import settings
from app.models.document import Document

client = AsyncOpenAI(api_key=settings.openai_api_key)


async def generate_suggestions(workspace_id: str, db: AsyncSession) -> list[str]:
    result = await db.execute(
        select(Document).where(Document.workspace_id == workspace_id, Document.status == "ready").limit(5)
    )
    docs = result.scalars().all()
    if not docs:
        return []

    from app.services.qdrant_service import QdrantService
    from app.services.embedding_service import embed_chunks
    qdrant = QdrantService()

    excerpts = []
    for doc in docs[:5]:
        embedded = await embed_chunks([{"chunk_text": doc.filename}])
        if embedded:
            chunks = await qdrant.search(str(workspace_id), embedded[0]["embedding"], limit=1)
            if chunks:
                excerpts.append(f"Document: {doc.filename}\n{chunks[0].get('chunk_text', '')[:300]}")

    if not excerpts:
        return []

    combined = "\n\n".join(excerpts)
    response = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "user",
            "content": f"Based on these document excerpts, suggest 4 specific questions a user might want to ask. Return as JSON array of strings. Questions should be specific to the content, not generic.\n\n{combined}",
        }],
        response_format={"type": "json_object"},
        max_tokens=500,
    )
    try:
        data = json.loads(response.choices[0].message.content or "{}")
        questions = data.get("questions", [])
        if not questions:
            for v in data.values():
                if isinstance(v, list):
                    questions = v
                    break
        return questions[:4]
    except Exception:
        return []
