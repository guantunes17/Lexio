import aiofiles
from docx import Document as DocxDocument


async def extract_docx(file_path: str) -> list[dict]:
    doc = DocxDocument(file_path)
    parts = []
    for para in doc.paragraphs:
        if para.text.strip():
            prefix = "#" * para.style.name.count("Heading") if "Heading" in para.style.name else ""
            parts.append(f"{prefix} {para.text}".strip() if prefix else para.text)
    for table in doc.tables:
        rows = []
        for row in table.rows:
            rows.append(" | ".join(cell.text.strip() for cell in row.cells))
        parts.append("\n".join(rows))

    full_text = "\n\n".join(parts)
    return [{"page_number": None, "text": full_text, "is_scanned": False, "images": []}]
