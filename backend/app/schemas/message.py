import uuid
from datetime import datetime
from pydantic import BaseModel


class MessageCreate(BaseModel):
    content: str


class CitationItem(BaseModel):
    document_id: str
    document_name: str
    chunk_text: str
    page_number: int | None = None


class MessageResponse(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    role: str
    content: str
    citations: list | None
    tokens_input: int | None
    tokens_output: int | None
    created_at: datetime

    model_config = {"from_attributes": True}
