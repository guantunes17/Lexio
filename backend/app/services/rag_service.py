import json
import re
import uuid
from datetime import datetime, timezone
from typing import AsyncGenerator

from openai import AsyncOpenAI
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.config import settings
from app.models.conversation import Conversation
from app.models.message import Message
from app.services.retrieval_service import retrieve_chunks
from app.services.prompt_service import build_prompt

client = AsyncOpenAI(api_key=settings.openai_api_key)

NO_DOCS_MSG = "No documents in this workspace yet. Upload some documents to start chatting."
NO_CHUNKS_MSG = "I couldn't find relevant information in your documents for this question. Try rephrasing or check if the right documents are uploaded."


async def run_rag_pipeline(
    user_message: str,
    workspace_id: str,
    conversation_id: str,
    db: AsyncSession,
) -> AsyncGenerator[bytes, None]:
    conv_result = await db.execute(select(Conversation).where(Conversation.id == uuid.UUID(conversation_id)))
    conv = conv_result.scalar_one_or_none()

    msgs_result = await db.execute(
        select(Message).where(Message.conversation_id == uuid.UUID(conversation_id)).order_by(Message.created_at.asc()).limit(10)
    )
    history = [{"role": m.role, "content": m.content} for m in msgs_result.scalars().all()]

    retrieved_docs = await retrieve_chunks(user_message, workspace_id)

    if not retrieved_docs:
        yield f"event: token\ndata: {json.dumps({'content': NO_CHUNKS_MSG})}\n\n".encode()
        yield f"event: done\ndata: {json.dumps({'message_id': None, 'tokens_input': 0, 'tokens_output': 0})}\n\n".encode()
        return

    messages = build_prompt(user_message, retrieved_docs, history)

    user_msg = Message(
        conversation_id=uuid.UUID(conversation_id),
        role="user",
        content=user_message,
    )
    db.add(user_msg)

    if conv and conv.title == "New Conversation":
        conv.title = user_message[:50]
        conv.updated_at = datetime.now(timezone.utc)

    await db.commit()

    full_response = ""
    tokens_input = 0
    tokens_output = 0

    stream = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=messages,
        stream=True,
        stream_options={"include_usage": True},
    )

    async for chunk in stream:
        if chunk.choices and chunk.choices[0].delta.content:
            token = chunk.choices[0].delta.content
            full_response += token
            yield f"event: token\ndata: {json.dumps({'content': token})}\n\n".encode()
        if chunk.usage:
            tokens_input = chunk.usage.prompt_tokens
            tokens_output = chunk.usage.completion_tokens

    citations = _extract_citations(full_response, retrieved_docs)
    yield f"event: citations\ndata: {json.dumps({'citations': citations})}\n\n".encode()

    assistant_msg = Message(
        conversation_id=uuid.UUID(conversation_id),
        role="assistant",
        content=full_response,
        citations=citations,
        tokens_input=tokens_input,
        tokens_output=tokens_output,
    )
    db.add(assistant_msg)
    if conv:
        conv.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(assistant_msg)

    yield f"event: done\ndata: {json.dumps({'message_id': str(assistant_msg.id), 'tokens_input': tokens_input, 'tokens_output': tokens_output})}\n\n".encode()


def _extract_citations(response_text: str, retrieved_docs: list[dict]) -> list[dict]:
    pattern = r'\[Source:\s*([^\]]+)\]'
    cited_names = set(re.findall(pattern, response_text))
    citations = []
    for doc in retrieved_docs:
        if any(name.strip().lower() in doc["document_name"].lower() or doc["document_name"].lower() in name.strip().lower() for name in cited_names):
            for chunk in doc["chunks"][:2]:
                citations.append({
                    "document_id": doc["document_id"],
                    "document_name": doc["document_name"],
                    "chunk_text": chunk["chunk_text"][:500],
                    "page_number": chunk.get("page_number"),
                })
    return citations
