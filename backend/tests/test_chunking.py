import pytest
from app.services.chunking_service import chunk_document, _split_text


def test_split_text_basic():
    text = "A" * 1200
    chunks = _split_text(text, chunk_size=1000, overlap=200)
    assert len(chunks) >= 2
    for c in chunks:
        assert len(c) <= 1000


def test_split_text_short():
    text = "Short text"
    chunks = _split_text(text)
    assert len(chunks) == 1
    assert chunks[0] == "Short text"


def test_chunk_document_txt():
    pages = [{"page_number": 1, "text": "Hello world. " * 100, "is_scanned": False, "images": []}]
    chunks = chunk_document(pages, "doc-1", "test.txt", "txt")
    assert len(chunks) > 0
    for c in chunks:
        assert "chunk_text" in c
        assert c["document_id"] == "doc-1"
        assert c["document_name"] == "test.txt"


def test_chunk_document_csv():
    rows = [f"row{i} | val{i}" for i in range(50)]
    pages = [{"headers": "col1 | col2", "rows": rows, "text": "col1 | col2\n" + "\n".join(rows), "is_scanned": False}]
    chunks = chunk_document(pages, "doc-2", "data.csv", "csv")
    assert len(chunks) == 3  # 50 rows / 20 per chunk = 3 chunks
    for c in chunks:
        assert c["chunk_text"].startswith("col1 | col2")
