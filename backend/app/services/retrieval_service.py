from app.services.embedding_service import embed_chunks
from app.services.qdrant_service import QdrantService


async def retrieve_chunks(question: str, workspace_id: str) -> list[dict]:
    embedded = await embed_chunks([{"chunk_text": question}])
    if not embedded:
        return []
    query_vector = embedded[0]["embedding"]

    qdrant = QdrantService()
    raw = await qdrant.search(workspace_id, query_vector, limit=10, score_threshold=0.3)

    by_doc: dict[str, dict] = {}
    for chunk in raw:
        doc_id = chunk.get("document_id", "unknown")
        if doc_id not in by_doc:
            by_doc[doc_id] = {"document_id": doc_id, "document_name": chunk.get("document_name", ""), "chunks": []}
        by_doc[doc_id]["chunks"].append({
            "chunk_text": chunk.get("chunk_text", ""),
            "page_number": chunk.get("page_number"),
            "chunk_index": chunk.get("chunk_index", 0),
            "score": chunk.get("score", 0),
        })

    for doc in by_doc.values():
        doc["chunks"].sort(key=lambda c: c["chunk_index"])

    return list(by_doc.values())
