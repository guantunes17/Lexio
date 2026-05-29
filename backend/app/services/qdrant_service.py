from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, MatchValue
import uuid

from app.config import settings

VECTOR_SIZE = 1536


class QdrantService:
    def __init__(self):
        self.client = AsyncQdrantClient(url=settings.qdrant_url)

    def _collection_name(self, workspace_id: str) -> str:
        return f"workspace_{workspace_id.replace('-', '_')}"

    async def create_collection(self, workspace_id: str):
        name = self._collection_name(workspace_id)
        collections = await self.client.get_collections()
        existing = [c.name for c in collections.collections]
        if name not in existing:
            await self.client.create_collection(
                collection_name=name,
                vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE),
            )

    async def upsert_chunks(self, workspace_id: str, chunks: list[dict]):
        name = self._collection_name(workspace_id)
        await self.create_collection(workspace_id)
        points = [
            PointStruct(
                id=str(uuid.uuid4()),
                vector=chunk["embedding"],
                payload={k: v for k, v in chunk.items() if k != "embedding"},
            )
            for chunk in chunks
        ]
        if points:
            await self.client.upsert(collection_name=name, points=points)

    async def search(self, workspace_id: str, query_vector: list[float], limit: int = 10, score_threshold: float = 0.3) -> list[dict]:
        name = self._collection_name(workspace_id)
        try:
            results = await self.client.search(
                collection_name=name,
                query_vector=query_vector,
                limit=limit,
                score_threshold=score_threshold,
            )
            return [{"score": r.score, **r.payload} for r in results]
        except Exception:
            return []

    async def delete_document_chunks(self, workspace_id: str, document_id: str):
        name = self._collection_name(workspace_id)
        try:
            await self.client.delete(
                collection_name=name,
                points_selector=Filter(
                    must=[FieldCondition(key="document_id", match=MatchValue(value=document_id))]
                ),
            )
        except Exception:
            pass

    async def delete_collection(self, workspace_id: str):
        name = self._collection_name(workspace_id)
        try:
            await self.client.delete_collection(collection_name=name)
        except Exception:
            pass
