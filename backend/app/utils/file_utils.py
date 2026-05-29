import os
import uuid
import aiofiles
from fastapi import UploadFile

ALLOWED_CONTENT_TYPES = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "text/plain": "txt",
    "text/markdown": "txt",
    "text/csv": "csv",
}

UPLOADS_BASE = os.getenv("UPLOADS_DIR", "/app/uploads")


async def validate_file(file: UploadFile) -> tuple[str, str | None]:
    content_type = file.content_type or ""
    if content_type not in ALLOWED_CONTENT_TYPES:
        ext = (file.filename or "").rsplit(".", 1)[-1].lower()
        ext_map = {"pdf": "application/pdf", "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "txt": "text/plain", "md": "text/markdown", "csv": "text/csv"}
        content_type = ext_map.get(ext, content_type)
        if content_type not in ALLOWED_CONTENT_TYPES:
            return content_type, f"File type not allowed: {file.filename}"
    return content_type, None


async def save_upload_file(content: bytes, filename: str, user_id: str, workspace_id: str) -> str:
    dir_path = os.path.join(UPLOADS_BASE, user_id, workspace_id)
    os.makedirs(dir_path, exist_ok=True)
    safe_name = f"{uuid.uuid4()}_{filename}"
    file_path = os.path.join(dir_path, safe_name)
    async with aiofiles.open(file_path, "wb") as f:
        await f.write(content)
    return file_path
