import pandas as pd


async def extract_csv(file_path: str) -> list[dict]:
    df = pd.read_csv(file_path)
    headers = " | ".join(df.columns.tolist())
    rows = [" | ".join(str(v) for v in row) for row in df.values.tolist()]
    return [{"page_number": None, "headers": headers, "rows": rows, "text": headers + "\n" + "\n".join(rows), "is_scanned": False, "images": []}]
