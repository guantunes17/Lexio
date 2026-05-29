import pdfplumber


async def extract_pdf(file_path: str) -> list[dict]:
    pages = []
    with pdfplumber.open(file_path) as pdf:
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            is_scanned = len(text.strip()) < 50
            if is_scanned:
                text = await _vision_fallback(file_path, i)
            pages.append({"page_number": i + 1, "text": text, "is_scanned": is_scanned, "images": []})
    return pages


async def _vision_fallback(file_path: str, page_index: int) -> str:
    try:
        import base64
        from pdf2image import convert_from_path
        from openai import AsyncOpenAI
        from app.config import settings

        client = AsyncOpenAI(api_key=settings.openai_api_key)
        images = convert_from_path(file_path, first_page=page_index + 1, last_page=page_index + 1)
        if not images:
            return ""

        import io
        buf = io.BytesIO()
        images[0].save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode()

        response = await client.chat.completions.create(
            model="gpt-4o",
            messages=[{
                "role": "user",
                "content": [
                    {"type": "text", "text": "Extract all text content from this document page. Preserve the structure including headers, paragraphs, tables, and lists. Return only the extracted text."},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}", "detail": "low"}},
                ],
            }],
            max_tokens=2000,
        )
        return response.choices[0].message.content or ""
    except Exception:
        return ""
