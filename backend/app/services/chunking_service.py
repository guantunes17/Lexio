def chunk_document(pages: list[dict], document_id: str, document_name: str, file_type: str) -> list[dict]:
    """Returns list of chunks with metadata."""
    if file_type == "csv":
        return _chunk_csv(pages, document_id, document_name)
    return _chunk_text(pages, document_id, document_name, file_type)


def _split_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> list[str]:
    separators = ["\n\n", "\n", ". ", " "]
    chunks = []
    while len(text) > chunk_size:
        split_pos = chunk_size
        for sep in separators:
            pos = text.rfind(sep, overlap, chunk_size)
            if pos > 0:
                split_pos = pos + len(sep)
                break
        chunks.append(text[:split_pos].strip())
        text = text[max(0, split_pos - overlap):]
    if text.strip():
        chunks.append(text.strip())
    return chunks


def _chunk_text(pages: list[dict], document_id: str, document_name: str, file_type: str) -> list[dict]:
    chunks = []
    for page in pages:
        text = page.get("text", "")
        if not text.strip():
            continue
        for i, chunk_text in enumerate(_split_text(text)):
            chunks.append({
                "document_id": document_id,
                "document_name": document_name,
                "chunk_text": chunk_text,
                "chunk_index": len(chunks),
                "page_number": page.get("page_number"),
                "file_type": file_type,
                "was_vision_extracted": page.get("is_scanned", False),
            })
    return chunks


def _chunk_csv(pages: list[dict], document_id: str, document_name: str) -> list[dict]:
    chunks = []
    for page in pages:
        headers = page.get("headers", "")
        rows = page.get("rows", [])
        group_size = 20
        for i in range(0, len(rows), group_size):
            group = rows[i:i + group_size]
            chunk_text = f"{headers}\n" + "\n".join(group)
            chunks.append({
                "document_id": document_id,
                "document_name": document_name,
                "chunk_text": chunk_text,
                "chunk_index": len(chunks),
                "page_number": None,
                "file_type": "csv",
                "row_range": f"{i}-{i + len(group)}",
                "was_vision_extracted": False,
            })
    return chunks
