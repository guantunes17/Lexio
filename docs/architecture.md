# Lexio Architecture

## Request Flow

```
Browser → Next.js (NextAuth) → FastAPI (JWT) → PostgreSQL / Qdrant / Redis
```

## Document Processing Pipeline

```
Upload → save to disk → enqueue in Redis → worker dequeues →
  extract text (pdfplumber / python-docx / pandas) →
  vision fallback for scanned pages (GPT-4o) →
  chunk (1000 chars, 200 overlap) →
  embed (text-embedding-3-small) →
  upsert to Qdrant collection → status = "ready"
```

## RAG Pipeline

```
User message → embed question → Qdrant cosine search (top 10, threshold 0.3) →
  group by document → build prompt with [Source: ...] attribution →
  stream GPT-4o-mini response via SSE → extract citations → persist messages
```

## Redis Key Schema

| Key | Purpose | TTL |
|---|---|---|
| `lexio:ratelimit:{user_id}:{category}` | Rate limit counter | 60s window |
| `lexio:cache:{workspace_id}:{question_hash}` | Cached RAG response | 1h |
| `lexio:queue:documents` | Processing job queue | — |
| `lexio:admin:metrics` | Metrics cache | 5m |
| `lexio:suggestions:{workspace_id}` | Suggestion cache | 1h |

## Qdrant Collections

One collection per workspace: `workspace_{workspace_id}` (underscores replace hyphens).
- Vector size: 1536 (text-embedding-3-small)
- Distance: Cosine
- Payload: document_id, document_name, chunk_text, chunk_index, page_number, file_type

## Auth Flow

1. User clicks "Sign in with Google/GitHub"
2. NextAuth completes OAuth, calls `POST /api/auth/callback` with profile
3. Backend upserts user, returns JWT (7-day expiry)
4. NextAuth session stores JWT as `backendToken`
5. Frontend API client reads session and sends `Authorization: Bearer <jwt>`
