import aiofiles


async def extract_txt(file_path: str) -> list[dict]:
    try:
        async with aiofiles.open(file_path, encoding="utf-8") as f:
            text = await f.read()
    except UnicodeDecodeError:
        async with aiofiles.open(file_path, encoding="latin-1") as f:
            text = await f.read()
    return [{"page_number": None, "text": text, "is_scanned": False, "images": []}]
