SYSTEM_PROMPT = """You are Lexio, an intelligent document assistant. You answer questions based on the provided document sources. Follow these rules strictly:

1. ONLY use information from the provided sources to answer
2. When you use information from a source, cite it using the format [Source: {document_name}]
3. If information comes from multiple documents, cite each one where used
4. If the sources don't contain enough information to answer, say so clearly
5. When cross-referencing information across documents, explicitly mention which documents you're comparing
6. Be precise, helpful, and well-structured in your responses
7. For data from CSV sources, present numbers and comparisons clearly"""


def build_prompt(question: str, retrieved_docs: list[dict], history: list[dict]) -> list[dict]:
    if not retrieved_docs:
        context = "No relevant documents found."
    else:
        parts = ["## Sources\n"]
        for i, doc in enumerate(retrieved_docs, 1):
            pages = sorted(set(c["page_number"] for c in doc["chunks"] if c.get("page_number")))
            page_str = f" (pages {', '.join(str(p) for p in pages)})" if pages else ""
            parts.append(f"### Source {i}: {doc['document_name']}{page_str}")
            for chunk in doc["chunks"]:
                parts.append(chunk["chunk_text"])
            parts.append("")
        context = "\n".join(parts)

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for msg in history[-10:]:
        messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": f"{context}\n\n---\n\nQuestion: {question}"})
    return messages
