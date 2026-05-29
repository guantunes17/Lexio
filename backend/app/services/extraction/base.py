async def extract_text(file_path: str, file_type: str) -> list[dict]:
    """Returns list of {page_number, text, is_scanned, images}."""
    if file_type == "pdf":
        from app.services.extraction.pdf_extractor import extract_pdf
        return await extract_pdf(file_path)
    elif file_type == "docx":
        from app.services.extraction.docx_extractor import extract_docx
        return await extract_docx(file_path)
    elif file_type == "csv":
        from app.services.extraction.csv_extractor import extract_csv
        return await extract_csv(file_path)
    else:
        from app.services.extraction.txt_extractor import extract_txt
        return await extract_txt(file_path)
