# Lexio — Claude Code Prompts (Sequential)

> **6 sequential prompts** — execute in order. Each prompt builds on the previous one.
> Generated: May 29, 2026

---

## Prompt 1: Project Setup + Docker Compose + Database Schema + Authentication

```
# Project: Lexio — Prompt 1/6: Foundation

## Overview
Lexio is a full-stack AI-powered document chat application with multi-document reasoning. Users upload documents (PDF, DOCX, TXT, CSV), organize them into workspaces, and chat with their documents — getting answers that cross-reference multiple sources with inline citations.

This prompt sets up the project foundation: monorepo structure, Docker Compose with all services, PostgreSQL database schema, and OAuth authentication (Google + GitHub).

## Tech Stack
- **Backend:** Python 3.12, FastAPI (async)
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/UI
- **Database:** PostgreSQL 16
- **Vector DB:** Qdrant (latest)
- **Cache/Queue:** Redis 7
- **Auth:** OAuth 2.0 (Google + GitHub) via NextAuth.js
- **Containerization:** Docker + Docker Compose

## Monorepo Structure
```
lexio/
├── docker-compose.yml
├── .env.example
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic/
│   │   └── versions/
│   ├── alembic.ini
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                  # FastAPI app entry point
│   │   ├── config.py                # Settings via pydantic-settings
│   │   ├── database.py              # SQLAlchemy async engine + session
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── user.py
│   │   │   ├── workspace.py
│   │   │   ├── document.py
│   │   │   ├── conversation.py
│   │   │   ├── message.py
│   │   │   ├── log.py
│   │   │   └── workspace_member.py  # Prepared for V2 sharing
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── user.py
│   │   │   ├── workspace.py
│   │   │   ├── document.py
│   │   │   ├── conversation.py
│   │   │   └── message.py
│   │   ├── api/
│   │   │   ├── __init__.py
│   │   │   ├── deps.py              # Dependencies (get_db, get_current_user)
│   │   │   ├── auth.py
│   │   │   ├── workspaces.py
│   │   │   ├── documents.py
│   │   │   ├── chat.py
│   │   │   └── admin.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── auth_service.py
│   │   │   └── workspace_service.py
│   │   └── utils/
│   │       └── __init__.py
│   └── tests/
│       ├── __init__.py
│       ├── conftest.py
│       └── test_auth.py
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   ├── components.json             # shadcn/UI config
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx          # Root layout with providers
│   │   │   ├── page.tsx            # Landing/redirect to login or dashboard
│   │   │   ├── login/
│   │   │   │   └── page.tsx
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx
│   │   │   ├── workspace/
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx
│   │   │   ├── admin/
│   │   │   │   └── page.tsx
│   │   │   └── api/
│   │   │       └── auth/
│   │   │           └── [...nextauth]/
│   │   │               └── route.ts
│   │   ├── components/
│   │   │   ├── ui/                  # shadcn/UI components
│   │   │   ├── auth/
│   │   │   ├── layout/
│   │   │   └── shared/
│   │   ├── lib/
│   │   │   ├── api.ts              # API client for FastAPI backend
│   │   │   ├── auth.ts             # NextAuth config
│   │   │   └── utils.ts
│   │   ├── hooks/
│   │   ├── types/
│   │   │   └── index.ts
│   │   └── providers/
│   │       └── index.tsx           # Theme + Auth + Query providers
│   └── public/
└── docs/
    └── architecture.md
```

## Docker Compose Configuration
Create `docker-compose.yml` with the following services:

1. **backend** — FastAPI app (build from `./backend/Dockerfile`)
   - Port: 8000
   - Depends on: postgres, qdrant, redis
   - Volumes: `./backend:/app` (for hot reload in dev)
   - Environment: loaded from `.env`

2. **frontend** — Next.js app (build from `./frontend/Dockerfile`)
   - Port: 3000
   - Depends on: backend
   - Volumes: `./frontend:/app` (for hot reload in dev)
   - Environment: loaded from `.env`

3. **postgres** — PostgreSQL 16
   - Port: 5432
   - Volume: `postgres_data:/var/lib/postgresql/data`
   - Default DB: `lexio`

4. **qdrant** — Qdrant latest
   - Ports: 6333 (HTTP), 6334 (gRPC)
   - Volume: `qdrant_data:/qdrant/storage`

5. **redis** — Redis 7 Alpine
   - Port: 6379
   - Volume: `redis_data:/data`

Create `.env.example` with all required environment variables:
- DATABASE_URL, REDIS_URL, QDRANT_URL
- OPENAI_API_KEY
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
- GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
- NEXTAUTH_SECRET, NEXTAUTH_URL
- JWT_SECRET_KEY, JWT_ALGORITHM=HS256

## PostgreSQL Database Schema (via Alembic)
Use SQLAlchemy 2.0 async with Alembic for migrations. All tables use UUID primary keys.

### Tables:

**users**
- id: UUID (PK)
- email: String (unique, indexed)
- name: String
- avatar_url: String (nullable)
- provider: String (google/github)
- provider_id: String
- created_at: DateTime (UTC)
- updated_at: DateTime (UTC)
- is_admin: Boolean (default false)

**workspaces**
- id: UUID (PK)
- name: String (max 100)
- description: String (nullable, max 500)
- user_id: UUID (FK → users.id, indexed)
- created_at: DateTime (UTC)
- updated_at: DateTime (UTC)

**workspace_members** (prepared for V2 sharing — create table but no endpoints)
- id: UUID (PK)
- workspace_id: UUID (FK → workspaces.id)
- user_id: UUID (FK → users.id)
- role: String (owner/editor/viewer)
- invited_at: DateTime (UTC)
- accepted_at: DateTime (nullable)
- Unique constraint on (workspace_id, user_id)

**documents**
- id: UUID (PK)
- workspace_id: UUID (FK → workspaces.id, indexed)
- filename: String
- file_type: String (pdf/docx/txt/csv)
- file_size: Integer (bytes)
- file_path: String (storage path)
- status: String (uploading/processing/ready/failed)
- processing_error: String (nullable)
- chunk_count: Integer (default 0)
- was_vision_processed: Boolean (default false)
- created_at: DateTime (UTC)
- updated_at: DateTime (UTC)

**conversations**
- id: UUID (PK)
- workspace_id: UUID (FK → workspaces.id, indexed)
- user_id: UUID (FK → users.id)
- title: String (auto-generated from first message)
- created_at: DateTime (UTC)
- updated_at: DateTime (UTC)

**messages**
- id: UUID (PK)
- conversation_id: UUID (FK → conversations.id, indexed)
- role: String (user/assistant)
- content: Text
- citations: JSONB (nullable — array of {document_id, document_name, chunk_text, page_number})
- tokens_input: Integer (nullable)
- tokens_output: Integer (nullable)
- created_at: DateTime (UTC)

**logs**
- id: UUID (PK)
- level: String (DEBUG/INFO/WARNING/ERROR/CRITICAL, indexed)
- message: Text
- module: String (auth/upload/processing/rag/chat/admin)
- user_id: UUID (nullable, FK → users.id)
- metadata: JSONB (nullable — extra context like traceback, request_id)
- created_at: DateTime (UTC, indexed)
- Index on created_at for 30-day retention cleanup

## Authentication Flow
1. Frontend uses NextAuth.js with Google and GitHub OAuth providers
2. On successful OAuth, NextAuth calls a backend endpoint `POST /api/auth/callback` with the user's OAuth profile (email, name, avatar, provider, provider_id)
3. Backend creates user if not exists (upsert by provider + provider_id), returns a JWT token
4. Frontend stores JWT and sends it as `Authorization: Bearer <token>` header on all subsequent API requests
5. Backend validates JWT on every protected endpoint via `get_current_user` dependency

Implement the following endpoints:
- `POST /api/auth/callback` — receive OAuth profile, upsert user, return JWT
- `GET /api/auth/me` — return current user profile
- `POST /api/auth/refresh` — refresh JWT token

## FastAPI App Setup
- Use lifespan context manager for startup/shutdown (DB connection, Redis connection)
- CORS middleware allowing frontend origin
- Request ID middleware (generate UUID per request for log correlation)
- Global exception handler that logs errors and returns structured error responses

## Workspace CRUD Endpoints
- `POST /api/workspaces` — create workspace (name, description)
- `GET /api/workspaces` — list user's workspaces (with document count and last activity)
- `GET /api/workspaces/{id}` — get workspace detail
- `PUT /api/workspaces/{id}` — update workspace
- `DELETE /api/workspaces/{id}` — delete workspace (cascade: documents, conversations, vectors in Qdrant)
- All endpoints filtered by current user (multi-tenancy)

## Frontend — Login Page Only (other pages in Prompt 6)
Create the login page with split-screen layout:
- Left half: Lexio branding (logo/name, tagline "Chat with your documents intelligently", subtle background pattern or gradient)
- Right half: "Sign in to Lexio" heading, Google OAuth button, GitHub OAuth button, styled with shadcn/UI
- Responsive: stacks vertically on mobile
- Support dark/light mode via next-themes

## Tests (pytest)
- `test_auth.py`: test user creation via callback, JWT generation, JWT validation, protected endpoint access without token returns 401
- Use httpx AsyncClient with TestClient
- Use a test database (SQLite in-memory or test PostgreSQL)

## Implementation Notes
- Use `pydantic-settings` for config management
- Use `python-jose` for JWT encoding/decoding
- Use `passlib` is NOT needed (OAuth only, no passwords)
- Backend Dockerfile: Python 3.12 slim, install requirements, uvicorn with reload for dev
- Frontend Dockerfile: Node 20 Alpine, npm install, next dev for dev
- Make sure `docker-compose up` starts everything and the login page is accessible at localhost:3000
```

---

## Prompt 2: Document Processing Pipeline

```
# Project: Lexio — Prompt 2/6: Document Processing Pipeline

## Context
This is prompt 2 of 6 for the Lexio project. Prompt 1 set up the monorepo structure, Docker Compose (FastAPI + Next.js + PostgreSQL + Qdrant + Redis), database schema, OAuth authentication, and workspace CRUD. All of that is already implemented and working.

## Overview
This prompt implements the complete document processing pipeline: file upload, text extraction (with vision-based fallback for scanned PDFs), chunking, embedding, and storage in Qdrant. The pipeline must handle PDF (text + scanned), DOCX, TXT/MD, and CSV files.

## Tech Stack Additions
- **Text extraction:** PyPDF2 or pdfplumber (PDFs), python-docx (DOCX), pandas (CSV)
- **Vision fallback:** OpenAI GPT-4o API with vision (for scanned PDFs and images in documents)
- **Embeddings:** OpenAI text-embedding-3-small
- **Vector DB client:** qdrant-client
- **Image handling:** pdf2image + Pillow (convert PDF pages to images)
- **System dependency:** poppler-utils (for pdf2image, add to Dockerfile)

## New Files
```
backend/app/
├── services/
│   ├── document_service.py        # Upload orchestration
│   ├── extraction/
│   │   ├── __init__.py
│   │   ├── base.py                # Abstract extractor interface
│   │   ├── pdf_extractor.py       # Text-based PDF extraction
│   │   ├── vision_extractor.py    # GPT-4o Vision fallback
│   │   ├── docx_extractor.py      # DOCX extraction
│   │   ├── txt_extractor.py       # TXT/MD extraction
│   │   └── csv_extractor.py       # CSV extraction
│   ├── chunking_service.py        # Chunking strategies
│   ├── embedding_service.py       # OpenAI embeddings
│   └── qdrant_service.py          # Qdrant collection management
├── utils/
│   └── file_utils.py              # MIME validation, file storage
```

## File Upload Flow

### API Endpoint
`POST /api/workspaces/{workspace_id}/documents` — multipart file upload
- Accept multiple files in a single request
- Validate per file:
  - MIME type matches extension (application/pdf, application/vnd.openxmlformats-officedocument.wordprocessingml.document, text/plain, text/markdown, text/csv)
  - File size ≤ 25MB
  - Total documents in workspace ≤ 25
- Save file to `./uploads/{user_id}/{workspace_id}/{uuid}_{filename}`
- Create document record in PostgreSQL with status="uploading"
- Return immediately with document IDs and status
- Trigger async processing (do NOT block the upload response)

### Supporting Endpoints
- `GET /api/workspaces/{workspace_id}/documents` — list documents with status
- `GET /api/workspaces/{workspace_id}/documents/{id}` — document detail (status, chunk_count, processing_error)
- `DELETE /api/workspaces/{workspace_id}/documents/{id}` — delete document + chunks from Qdrant + file from disk

## Processing Pipeline (Async)
After upload, each document goes through this pipeline asynchronously. Update document status at each stage.

### Step 1: Text Extraction (status → "processing")
Route by file type:

**PDF Extractor:**
1. Try extracting text with pdfplumber (page by page)
2. For each page, check if extracted text is meaningful (len(text.strip()) > 50 characters)
3. If a page has no/minimal text → flag as scanned page
4. Also extract embedded images from pages using pdfplumber
5. Return: list of {page_number, text, is_scanned, images[]}

**Vision Fallback (for scanned pages and images):**
1. For each scanned page: convert to image (pdf2image), send to GPT-4o Vision API with prompt: "Extract all text content from this document page. Preserve the structure including headers, paragraphs, tables, and lists. Return only the extracted text."
2. For each embedded image in any page: send to GPT-4o Vision API with prompt: "Describe this image in detail. If it contains a chart, graph, or table, extract the data and describe the trends. If it contains text, extract the text."
3. Set document.was_vision_processed = True
4. Use detail="low" for cost optimization on initial pass; retry with detail="high" if extraction is poor

**DOCX Extractor:**
- Use python-docx to extract paragraphs, tables (convert to text), and headers
- Preserve document structure (heading levels → markdown headers)

**TXT/MD Extractor:**
- Read file content directly
- Detect encoding (utf-8, latin-1 fallback)

**CSV Extractor:**
- Use pandas to read CSV
- Store column headers separately
- Convert to text representation preserving structure

### Step 2: Chunking
Use a chunking service with different strategies by content type:

**Text content (PDF, DOCX, TXT):**
- Recursive character text splitter
- Chunk size: 1000 characters
- Overlap: 200 characters
- Split on: ["\n\n", "\n", ". ", " "]
- Each chunk gets metadata: {document_id, document_name, page_number (if PDF), chunk_index, file_type}

**CSV content:**
- Chunk by groups of 20 rows
- Prepend column headers to EVERY chunk (critical for context)
- Each chunk gets metadata: {document_id, document_name, row_range, file_type: "csv"}

**Vision-extracted content:**
- Same as text content strategy
- Additional metadata: {was_vision_extracted: true, source_type: "scanned_page" | "embedded_image"}

### Step 3: Embedding
- Use OpenAI text-embedding-3-small (1536 dimensions)
- Batch embeddings: send up to 100 chunks per API call for efficiency
- Handle rate limiting: retry with exponential backoff on 429 errors

### Step 4: Store in Qdrant
- Collection strategy: ONE collection per workspace, named `workspace_{workspace_id}`
- Create collection if not exists (vector size: 1536, distance: Cosine)
- Store each chunk as a point with:
  - id: UUID
  - vector: embedding
  - payload: {document_id, document_name, chunk_text, chunk_index, page_number, file_type, was_vision_extracted, created_at}
- After successful storage: update document status → "ready", set chunk_count

### Error Handling
- If any step fails: set document status → "failed", store error message in processing_error field
- Log the full error with traceback (ERROR level)
- Do not fail the entire batch if one document fails — continue processing others

## Qdrant Service
- `create_collection(workspace_id)` — create collection with proper config
- `upsert_chunks(workspace_id, chunks_with_embeddings)` — batch upsert
- `delete_document_chunks(workspace_id, document_id)` — delete all chunks for a document
- `delete_collection(workspace_id)` — delete entire collection (when workspace is deleted)

## Tests
- `test_upload.py`: test file validation (size, type, count limit), document creation
- `test_extraction.py`: test PDF text extraction, DOCX extraction, CSV extraction (use small fixture files)
- `test_chunking.py`: test chunk sizes, overlap, CSV header preservation
- Mock OpenAI API calls in tests

## Implementation Notes
- Use `asyncio.create_task()` or `BackgroundTasks` to process documents after upload response
- Install poppler-utils in the backend Dockerfile: `RUN apt-get update && apt-get install -y poppler-utils`
- Create an `uploads/` directory mounted as a Docker volume
- Use `aiofiles` for async file operations
- The GPT-4o Vision calls should use the chat completions endpoint with image_url content type (base64 encoded)
```

---

## Prompt 3: RAG Pipeline + Streaming Chat with Citations

```
# Project: Lexio — Prompt 3/6: RAG Pipeline + Streaming Chat

## Context
This is prompt 3 of 6 for the Lexio project. Previous prompts implemented:
- Prompt 1: Monorepo, Docker Compose, PostgreSQL schema, OAuth auth, workspace CRUD
- Prompt 2: Document upload, text extraction (with vision fallback), chunking, embedding, Qdrant storage

All of the above is working. Documents are being uploaded, processed, and stored as vectors in Qdrant.

## Overview
This prompt implements the core RAG pipeline: receiving a user question, retrieving relevant chunks from multiple documents via Qdrant, assembling a prompt with source attribution, streaming the response token-by-token via SSE, and persisting the conversation with citation metadata.

## New/Modified Files
```
backend/app/
├── services/
│   ├── rag_service.py             # RAG orchestration
│   ├── retrieval_service.py       # Qdrant search + reranking
│   ├── prompt_service.py          # Prompt assembly with sources
│   ├── chat_service.py            # Chat + streaming orchestration
│   └── suggestion_service.py      # Prompt suggestions based on docs
├── api/
│   ├── chat.py                    # Chat endpoints (modified)
│   └── suggestions.py             # Suggestion endpoint
```

## RAG Pipeline Flow

### 1. Retrieval (retrieval_service.py)
When the user sends a message:

1. Embed the user's question using text-embedding-3-small
2. Search Qdrant collection `workspace_{workspace_id}` with:
   - Vector similarity search (cosine)
   - Limit: top 10 chunks
   - Score threshold: 0.3 (discard low-relevance chunks)
3. Group retrieved chunks by document_id
4. For each document group, sort chunks by chunk_index (maintain document order)
5. Return structured results: [{document_id, document_name, chunks: [{chunk_text, page_number, score}]}]

### 2. Prompt Assembly (prompt_service.py)
Build the LLM prompt with clear source attribution:

System prompt:
```
You are Lexio, an intelligent document assistant. You answer questions based on the provided document sources. Follow these rules strictly:

1. ONLY use information from the provided sources to answer
2. When you use information from a source, cite it using the format [Source: {document_name}]
3. If information comes from multiple documents, cite each one where used
4. If the sources don't contain enough information to answer, say so clearly
5. When cross-referencing information across documents, explicitly mention which documents you're comparing
6. Be precise, helpful, and well-structured in your responses
7. For data from CSV sources, present numbers and comparisons clearly
```

Context section:
```
## Sources

### Source 1: {document_name} (pages {page_numbers})
{chunk_text_1}
{chunk_text_2}

### Source 2: {document_name} (pages {page_numbers})
{chunk_text_1}
...
```

Include conversation history (last 10 messages) for context continuity.

### 3. Streaming Response (chat_service.py)
- Call OpenAI GPT-4o-mini with `stream=True`
- Stream response via Server-Sent Events (SSE)
- SSE event format:
  ```
  event: token
  data: {"content": "token_text"}

  event: citations
  data: {"citations": [{document_id, document_name, chunk_text, page_number}]}

  event: done
  data: {"message_id": "uuid", "tokens_input": N, "tokens_output": N}
  ```
- Parse the streamed response to extract citation references ([Source: doc_name])
- After streaming completes, resolve citations: match [Source: doc_name] references to actual document metadata from the retrieval results

### 4. Persistence
After stream completes:
- Save user message to `messages` table (role="user")
- Save assistant message to `messages` table (role="assistant") with:
  - Full response text in `content`
  - Resolved citations in `citations` JSONB field
  - Token counts in `tokens_input` and `tokens_output`
- Update conversation `updated_at`
- Auto-generate conversation title from first user message (truncate to 50 chars or use LLM to summarize)

## API Endpoints

### Chat
- `POST /api/workspaces/{workspace_id}/conversations` — create new conversation, returns conversation_id
- `GET /api/workspaces/{workspace_id}/conversations` — list conversations (id, title, updated_at) sorted by most recent
- `GET /api/workspaces/{workspace_id}/conversations/{id}` — get conversation with all messages
- `DELETE /api/workspaces/{workspace_id}/conversations/{id}` — delete conversation
- `POST /api/workspaces/{workspace_id}/conversations/{id}/messages` — send message, returns SSE stream
  - Request body: {content: string}
  - Response: text/event-stream (SSE)

### Prompt Suggestions
- `GET /api/workspaces/{workspace_id}/suggestions` — returns 3-4 suggested questions based on workspace documents
  - Implementation: take first chunk of each document (up to 5 docs), send to GPT-4o-mini with prompt: "Based on these document excerpts, suggest 4 specific questions a user might want to ask. Return as JSON array of strings. Questions should be specific to the content, not generic."
  - Cache suggestions in Redis (key: `suggestions:{workspace_id}`, TTL: 1 hour). Invalidate when documents are added/removed.

## Multi-Document Reasoning
The key differentiator. The prompt and retrieval are designed so that:
- Chunks from multiple documents are retrieved and clearly labeled by source
- The system prompt instructs the model to cross-reference and compare
- Citations track which document contributed to each part of the answer
- Example: "According to [Source: Q1_Report.pdf], revenue was $10M, while [Source: Q2_Report.pdf] shows it increased to $12M"

## Tests
- `test_retrieval.py`: test Qdrant search returns results, respects score threshold, groups by document
- `test_chat.py`: test conversation creation, message persistence, SSE streaming format
- Mock OpenAI streaming responses in tests
- Test multi-document citation extraction

## Implementation Notes
- Use `fastapi.responses.StreamingResponse` with `media_type="text/event-stream"`
- Use `openai.AsyncOpenAI` client for async streaming
- For SSE: ensure proper `\n\n` delimiters between events
- Handle edge case: workspace with no documents → return helpful message "No documents in this workspace yet. Upload some documents to start chatting."
- Handle edge case: no relevant chunks found (all below threshold) → return "I couldn't find relevant information in your documents for this question. Try rephrasing or check if the right documents are uploaded."
- Conversation history in prompt: include last 10 messages (5 user + 5 assistant) to stay within context limits
```

---

## Prompt 4: Redis Integration (Rate Limiting + Processing Queue + Cache) + Logging

```
# Project: Lexio — Prompt 4/6: Redis + Logging

## Context
This is prompt 4 of 6 for the Lexio project. Previous prompts implemented:
- Prompt 1: Monorepo, Docker Compose, PostgreSQL schema, OAuth auth, workspace CRUD
- Prompt 2: Document upload, text extraction (vision fallback), chunking, embedding, Qdrant storage
- Prompt 3: RAG pipeline, streaming chat with SSE, multi-document citations, prompt suggestions

All of the above is working. Users can upload documents, chat with them, and get streaming responses with citations.

## Overview
This prompt adds three Redis-powered features (rate limiting, document processing queue, response cache) and a comprehensive logging system with Loguru that persists to PostgreSQL.

## New/Modified Files
```
backend/app/
├── services/
│   ├── redis_service.py           # Redis connection + helpers
│   ├── rate_limiter.py            # Rate limiting logic
│   ├── queue_service.py           # Document processing queue
│   └── cache_service.py           # Response cache
├── middleware/
│   ├── __init__.py
│   ├── rate_limit.py              # Rate limit middleware
│   └── request_id.py              # Request ID middleware (may already exist)
├── logging/
│   ├── __init__.py
│   ├── setup.py                   # Loguru configuration
│   ├── db_handler.py              # Custom Loguru handler → PostgreSQL
│   └── context.py                 # Log context (request_id, user_id)
├── tasks/
│   ├── __init__.py
│   ├── document_worker.py         # Queue consumer for document processing
│   └── log_cleanup.py             # 30-day log retention cleanup task
```

## Redis Service (redis_service.py)
- Async Redis client using `redis.asyncio`
- Connection pool with health check
- Initialize on FastAPI startup, close on shutdown
- Key prefix: `lexio:` for all keys to avoid collisions

## 1. Rate Limiting

### Implementation
- Token bucket algorithm per user per endpoint category
- Redis keys: `lexio:ratelimit:{user_id}:{category}` with TTL

### Limits
| Category | Limit | Window |
|---|---|---|
| chat | 20 requests | per minute |
| upload | 10 requests | per minute |
| processing | 5 requests | per minute |
| general (other endpoints) | 60 requests | per minute |

### Middleware
- Create a FastAPI middleware or dependency that:
  1. Extracts user_id from JWT
  2. Determines rate limit category from the route
  3. Checks Redis counter
  4. If under limit: increment counter, proceed
  5. If over limit: return 429 with JSON `{"error": "Rate limit exceeded", "retry_after": N}` and `Retry-After` header
- Add `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` response headers

## 2. Document Processing Queue

### Problem
Currently (from Prompt 2), documents are processed via `asyncio.create_task()`. This doesn't control concurrency — 10 simultaneous uploads could fire 10 parallel OpenAI API calls.

### Solution
Replace with a Redis-based queue:

1. On upload: instead of processing immediately, push job to Redis list `lexio:queue:documents`
   - Job payload: `{document_id, workspace_id, file_path, file_type, user_id}`
2. Run a background worker that:
   - Polls the queue with `BLPOP` (blocking pop)
   - Processes one document at a time (sequential)
   - Optionally: allow 2-3 concurrent workers via configurable `MAX_CONCURRENT_PROCESSING` env var
3. Update document status in PostgreSQL as processing progresses
4. On failure: retry up to 3 times with exponential backoff, then set status="failed"

### Worker
- Run as a separate async task within the FastAPI process (via lifespan)
- Or optionally as a separate process (for future scaling)
- Log each step of processing

## 3. Response Cache

### Implementation
- Cache key: `lexio:cache:{workspace_id}:{hash(question)}` where hash is MD5 of the lowercase trimmed question
- Cache value: JSON `{response, citations, created_at}`
- TTL: 1 hour
- Cache invalidation: when documents are added or removed from workspace, delete all cache keys for that workspace: `lexio:cache:{workspace_id}:*`

### Logic in chat_service
1. Before calling RAG pipeline, check cache
2. If cache hit: return cached response (still via SSE but send all at once as a single token event, for consistent frontend handling)
3. If cache miss: proceed with RAG pipeline, store result in cache after completion
4. Add `X-Cache: HIT` or `X-Cache: MISS` response header

## 4. Logging System

### Loguru Setup (logging/setup.py)
Configure Loguru with:

1. **Console handler** — colorized output, format: `{time:YYYY-MM-DD HH:mm:ss} | {level} | {extra[request_id]} | {module}:{function}:{line} | {message}`
2. **PostgreSQL handler** — custom sink that writes to the `logs` table
3. **Log levels controlled by env var** `LOG_LEVEL` (default: "INFO" in production, "DEBUG" in development)

### Custom DB Handler (logging/db_handler.py)
- Batch insert logs to PostgreSQL for performance (buffer up to 50 logs or flush every 5 seconds, whichever comes first)
- Use async insert to not block the request
- Extract user_id and request_id from Loguru context extras

### Log Context (logging/context.py)
- Middleware that sets context for every request:
  - `request_id`: UUID generated per request
  - `user_id`: extracted from JWT (if authenticated)
  - `path`: request path
  - `method`: HTTP method

### What to Log

**INFO level (always on):**
- User login: `"User logged in" | user_id, provider`
- Workspace created/deleted: `"Workspace created" | workspace_id, user_id`
- Document uploaded: `"Document uploaded" | document_id, filename, file_type, file_size`
- Document processing started/completed: `"Processing complete" | document_id, chunk_count, duration_ms, was_vision_processed`
- Chat message: `"Chat query" | conversation_id, workspace_id, user_id` (do NOT log the actual question content for privacy)
- Rate limit hit: `"Rate limit exceeded" | user_id, category, limit`
- Cache hit/miss: `"Cache HIT" | workspace_id` or `"Cache MISS"`

**WARNING level:**
- PDF with partial text extraction: `"Partial extraction" | document_id, pages_extracted, pages_failed`
- Rate limit approaching (80% of limit): `"Rate limit warning" | user_id, category, current, limit`
- OpenAI API retry: `"OpenAI API retry" | attempt, error`
- Document processing retry: `"Processing retry" | document_id, attempt, error`

**ERROR level (always on):**
- Document processing failure: `"Processing failed" | document_id, error, traceback`
- OpenAI API failure (after retries): `"OpenAI API failed" | error, traceback`
- Auth failure: `"Auth failed" | error`
- Unhandled exceptions: full traceback with request context

**DEBUG level (off by default, enable via LOG_LEVEL=DEBUG):**
- Individual chunks created: `"Chunk created" | document_id, chunk_index, char_count`
- Qdrant search results: `"Retrieved chunks" | workspace_id, query_hash, num_results, scores`
- Prompt assembled: `"Prompt assembled" | token_count, num_sources`
- Redis operations: `"Redis SET/GET" | key, ttl`

### 30-Day Retention Cleanup
- Create a scheduled task (run daily via asyncio loop or APScheduler)
- Delete logs older than 30 days from PostgreSQL
- Log the cleanup: `"Log cleanup" | deleted_count, oldest_retained`

## Tests
- `test_rate_limiter.py`: test rate limit enforcement, counter reset, 429 response format
- `test_cache.py`: test cache hit/miss, invalidation on document change
- `test_logging.py`: test log levels, DB persistence, context propagation

## Implementation Notes
- Install: `pip install redis loguru apscheduler`
- Loguru replaces the standard `logging` module — remove any existing stdlib logging setup
- Use `loguru.logger.bind(request_id=..., user_id=...)` for context
- Redis connection string from env: `REDIS_URL=redis://redis:6379/0`
- The document processing worker should be started in the FastAPI lifespan handler
- Make sure rate limiting doesn't apply to the auth callback endpoint
- Make sure the log cleanup task runs on app startup and then every 24 hours
```

---

## Prompt 5: Admin Dashboard (Backend + Frontend)

```
# Project: Lexio — Prompt 5/6: Admin Dashboard

## Context
This is prompt 5 of 6 for the Lexio project. Previous prompts implemented:
- Prompt 1: Monorepo, Docker Compose, PostgreSQL schema, OAuth auth, workspace CRUD
- Prompt 2: Document processing pipeline (upload, extraction, vision, chunking, embedding, Qdrant)
- Prompt 3: RAG pipeline, streaming chat with SSE, multi-document citations
- Prompt 4: Redis (rate limiting, processing queue, response cache) + Loguru logging (console + PostgreSQL + 30-day retention)

All of the above is working.

## Overview
This prompt builds the admin dashboard — a protected page accessible only to admin users. It includes a filterable logs table and a metrics overview panel showing system health and usage stats. This is both a backend API and frontend page.

## Admin Authorization
- Admin access is controlled by the `is_admin` boolean on the `users` table
- Create a dependency `get_admin_user` that checks `current_user.is_admin == True`, returns 403 if not
- All `/api/admin/*` endpoints require this dependency
- The first user to sign up OR a user set via env var `ADMIN_EMAIL` should be auto-promoted to admin

## Backend — Admin API Endpoints

### Logs
`GET /api/admin/logs` — paginated, filterable log entries
- Query params:
  - `level`: filter by log level (DEBUG/INFO/WARNING/ERROR/CRITICAL) — optional, accepts comma-separated for multiple
  - `module`: filter by module (auth/upload/processing/rag/chat/admin) — optional
  - `user_id`: filter by specific user — optional
  - `search`: full-text search in message field — optional
  - `date_from`, `date_to`: date range filter — optional
  - `page`: page number (default 1)
  - `per_page`: items per page (default 50, max 100)
- Response: `{items: [...], total, page, per_page, total_pages}`
- Each log item: `{id, level, message, module, user_id, user_email, metadata, created_at}`
- Default sort: most recent first

### Metrics
`GET /api/admin/metrics` — aggregated system metrics
- Response:
```json
{
  "overview": {
    "total_users": 0,
    "total_workspaces": 0,
    "total_documents": 0,
    "total_conversations": 0,
    "total_messages": 0
  },
  "documents": {
    "by_status": {"ready": 0, "processing": 0, "failed": 0},
    "by_type": {"pdf": 0, "docx": 0, "txt": 0, "csv": 0},
    "vision_processed_count": 0,
    "total_chunks": 0
  },
  "usage_today": {
    "chat_queries": 0,
    "documents_uploaded": 0,
    "documents_processed": 0
  },
  "usage_7_days": {
    "chat_queries_by_day": [{"date": "2026-05-29", "count": 0}, ...],
    "documents_by_day": [{"date": "2026-05-29", "count": 0}, ...]
  },
  "costs": {
    "estimated_embedding_tokens": 0,
    "estimated_chat_tokens_input": 0,
    "estimated_chat_tokens_output": 0,
    "estimated_vision_pages": 0,
    "estimated_cost_usd": 0.00
  },
  "errors": {
    "last_24h": 0,
    "last_7_days": 0,
    "recent_errors": [{"message": "...", "module": "...", "created_at": "..."}]
  }
}
```
- Cost estimation formula:
  - Embeddings: total tokens × $0.02 / 1,000,000
  - Chat input: total tokens × $0.15 / 1,000,000
  - Chat output: total tokens × $0.60 / 1,000,000
  - Vision: estimated pages × $0.003 (approximate per page)

## Frontend — Admin Page (/admin)

### Access Control
- Check if current user is admin before rendering
- Non-admin users see a "You don't have access to this page" message with a button to go back to dashboard
- Admin link appears in the sidebar only for admin users

### Layout
Use the same app layout (sidebar) but with admin-specific content in the center area.

### Metrics Section (Top)
A grid of stat cards (shadcn/UI Card component) showing:
- Row 1: Total Users, Total Workspaces, Total Documents, Total Conversations
- Row 2: Documents by Status (ready/processing/failed as small bar chart or badges), Chat Queries Today, Estimated Cost (USD)
- Row 3: 7-day activity chart (line chart) showing chat queries and documents uploaded by day — use recharts
- Row 4: Recent Errors card — list of last 5 errors with timestamp, module, message (clickable to filter logs)

### Logs Section (Bottom)
Full-width filterable table:
- **Filters bar** (top of table):
  - Level dropdown (multi-select): DEBUG, INFO, WARNING, ERROR, CRITICAL — with color-coded badges
  - Module dropdown: auth, upload, processing, rag, chat, admin
  - Date range picker
  - Search input (debounced, searches in message field)
  - Clear filters button
- **Table columns**: Timestamp, Level (color-coded badge), Module, Message (truncated, expandable), User, Actions
- **Expandable rows**: clicking a row expands to show full message + metadata JSON (formatted)
- **Pagination**: page numbers + per_page selector
- **Auto-refresh toggle**: option to auto-refresh logs every 10 seconds
- Use shadcn/UI Table, Badge, Select, Input, DatePicker components

### Styling
- Dark/light mode support (follows app theme)
- Responsive: on mobile, stat cards stack to single column, table becomes scrollable horizontally
- Level colors: DEBUG=gray, INFO=blue, WARNING=yellow, ERROR=red, CRITICAL=purple

## Tests
- `test_admin.py`: test admin authorization (non-admin gets 403), log filtering, metrics calculation
- Test that cost estimation math is correct

## Implementation Notes
- Use SQLAlchemy aggregate functions for metrics (COUNT, SUM, GROUP BY)
- Cache metrics in Redis (key: `lexio:admin:metrics`, TTL: 5 minutes) to avoid heavy queries on every page load
- The 7-day chart data should be a single efficient query, not 7 separate queries
- Install recharts in frontend: `npm install recharts`
```

---

## Prompt 6: Frontend Complete (All Screens)

```
# Project: Lexio — Prompt 6/6: Frontend Complete

## Context
This is the final prompt (6 of 6) for the Lexio project. Previous prompts implemented:
- Prompt 1: Monorepo, Docker Compose, PostgreSQL schema, OAuth auth, workspace CRUD, login page
- Prompt 2: Document processing pipeline
- Prompt 3: RAG pipeline, streaming chat with SSE, multi-document citations
- Prompt 4: Redis (rate limiting, queue, cache) + Loguru logging
- Prompt 5: Admin dashboard (backend API + frontend page)

The backend is fully functional. The login page exists. The admin page exists. This prompt builds ALL remaining frontend pages and components.

## Overview
Build the complete Lexio frontend: dashboard with workspace cards, workspace creation wizard, chat interface with dual collapsible sidebars, document management, settings modal, empty states, and responsive design. Every screen must support dark/light mode.

## Global Layout & Navigation

### App Shell (src/app/(app)/layout.tsx)
Authenticated layout wrapper:
- Collapsible left sidebar (default expanded on desktop, collapsed on mobile)
- Sidebar content:
  - Lexio logo/name at top
  - "Dashboard" nav link
  - "Admin" nav link (only if user.is_admin)
  - Theme toggle (sun/moon icon)
  - User avatar + name at bottom (click → settings modal)
- Main content area (children)
- Sidebar collapse: hamburger icon toggles, remembers state in localStorage

### Theme
- Use `next-themes` with `ThemeProvider`
- Colors via CSS variables in Tailwind (shadcn/UI pattern)
- Toggle in sidebar switches between light/dark
- System preference as default

## Page: Dashboard (/dashboard)

### Workspace Card Grid
- Responsive grid: 3 columns desktop, 2 tablet, 1 mobile
- Each card (shadcn/UI Card):
  - Workspace name (heading)
  - Description (muted text, truncated to 2 lines)
  - Stats row: document count icon + number, message count icon + number
  - Last activity: relative time ("2 hours ago")
  - Click anywhere on card → navigate to /workspace/{id}
  - Hover: subtle shadow/border color change
  - Context menu (three dots) or right-click: Rename, Delete (with confirmation dialog)

### Create Workspace Button
- Prominent "+ New Workspace" button (top right)
- Opens the creation wizard modal

### Empty State (no workspaces)
When user has zero workspaces:
- Centered content with:
  - Illustration or icon (folder with sparkle/document icon)
  - Heading: "Welcome to Lexio!"
  - Subheading: "Create your first workspace to start chatting with your documents."
  - Explanation: "A workspace is a collection of documents you can ask questions about. Upload PDFs, Word docs, text files, or CSVs and Lexio will help you find answers across all of them."
  - Primary CTA button: "Create your first workspace" → opens wizard
- The empty state should feel inviting, not broken

## Component: Workspace Creation Wizard (Modal)
Multi-step modal (shadcn/UI Dialog + custom stepper):

### Step 1: Details
- Workspace name input (required, max 100 chars, auto-focused)
- Description textarea (optional, max 500 chars)
- "Next" button (disabled until name is filled)
- Step indicator: ● ○ ○

### Step 2: Upload Documents (Optional)
- Drag & drop zone (dashed border, icon, "Drag files here or click to browse")
- Accepted formats shown: PDF, DOCX, TXT, CSV (up to 25MB each)
- File list below drop zone:
  - Each file: icon by type (PDF red, DOCX blue, TXT gray, CSV green), filename, size, remove button
- "Skip this step" link + "Next" button
- Step indicator: ○ ● ○

### Step 3: Confirmation
- Summary: "Workspace '{name}' will be created with {N} documents"
- "Create Workspace" primary button
- On create: API call, show loading spinner, on success redirect to /workspace/{id}
- If documents were added: show processing status toast
- Step indicator: ○ ○ ●

## Page: Workspace / Chat (/workspace/[id])

This is the core page of the app. Three-panel layout:

### Left Sidebar (Conversations) — Collapsible
- Width: 260px (desktop), full overlay (mobile)
- Header: "Conversations" + "New Chat" button (icon)
- List of conversations:
  - Title (truncated)
  - Relative timestamp
  - Active conversation highlighted
  - Click → loads conversation
  - Hover → shows delete icon
- Empty state: "No conversations yet. Ask a question to get started!"
- Collapse: arrow icon or drag edge

### Center: Chat Area
**Chat header:**
- Conversation title (editable on click)
- Breadcrumb: Workspace name → Conversation title

**Messages area:**
- Scrollable container, auto-scroll to bottom on new messages
- User messages: right-aligned, primary color bubble
- Assistant messages: left-aligned, muted background bubble
  - Markdown rendering (headings, bold, italic, code blocks, lists)
  - **Citation badges**: inline [Source: Document Name] rendered as clickable badges
    - Badge style: small pill with document icon + name, color-coded by document
    - On click: opens a popover/tooltip showing the relevant chunk text and page number
    - Multiple citations from same document → same color
- Streaming: tokens appear one by one with a blinking cursor at the end
- Loading state: typing indicator (three dots animation) while waiting for first token

**Prompt suggestions:**
- Shown when conversation is empty (no messages yet)
- 3-4 suggestion chips/buttons below the input
- Styled as outlined pills
- Click → sends that question
- Disappear after first message

**Input area (bottom):**
- Textarea with auto-resize (grows up to 4 lines, then scrolls)
- Send button (arrow icon) — disabled when empty
- Send on Enter (Shift+Enter for newline)
- Disabled with "Processing documents..." message if workspace has documents in processing state

**Empty state (no conversations, no documents):**
- "Upload some documents to start chatting"
- CTA: "Upload Documents" button → opens upload modal
- Explains: "Lexio will read your documents and let you ask questions about them. You can cross-reference information across multiple documents."

**Empty state (has documents, no conversations):**
- "Your documents are ready! Ask me anything."
- Show prompt suggestions
- Explains: "Try asking a specific question about your documents. I'll cite my sources."

### Right Sidebar (Documents) — Collapsible
- Width: 280px (desktop), full overlay (mobile)
- Header: "Documents" + "Upload" button (icon)
- Document list:
  - Each document:
    - File type icon (color-coded: PDF=red, DOCX=blue, TXT=gray, CSV=green)
    - Filename (truncated)
    - File size (formatted: "2.3 MB")
    - Status badge: "Ready" (green), "Processing" (yellow, animated), "Failed" (red)
    - If failed: hover shows error tooltip
    - Delete button (with confirmation)
  - Processing documents show a progress indicator (spinner or progress bar)
- "Upload" button opens upload modal
- Empty state: "No documents in this workspace. Upload files to get started." with upload CTA
- Collapse: arrow icon or drag edge

## Component: Upload Modal
Reusable modal for document upload:
- Drag & drop zone with visual feedback (border color change on drag over)
- File browser button
- Validation (instant, inline errors):
  - Wrong file type → inline error: "Only PDF, DOCX, TXT, and CSV files are accepted"
  - File too large → inline error: "{filename} exceeds 25MB limit"
  - Workspace limit → modal error: "This workspace already has 25 documents (maximum)"
- Upload progress:
  - Each file: filename, type icon, progress bar (0-100%), status text
  - Upload to backend → "Uploading..." → "Processing..." → "Ready" (auto-update via polling)
- "Done" button closes modal when all uploads complete

## Component: Settings Modal (Drawer)
Opens from user avatar click in sidebar. Drawer from right side.
- **Account section:** profile photo, name, email (read-only from OAuth)
- **Appearance section:** Theme toggle (Light / Dark / System) with radio buttons
- **About section:** "Lexio v1.0" + link to GitHub repo
- Close on backdrop click or X button

## Feedback System (Global)

### Toast (non-critical)
Use shadcn/UI Toast (via Sonner):
- Position: top-right
- Auto-dismiss: 4 seconds
- Examples: "Document uploaded", "Workspace created", "Connection restored"

### Modal (blocking errors)
Use shadcn/UI AlertDialog:
- Centered, blocks interaction
- Always includes: clear error description + resolution action
- Examples:
  - "Upload Failed — {filename} could not be uploaded. [Try Again] [Cancel]"
  - "Processing Error — Document could not be processed. The file may be corrupted. [Remove Document] [Retry]"
  - "Rate Limit — You've exceeded the request limit. Please wait {N} seconds. [OK]"

### Inline errors
- Form validation: red border on field + error text below
- Use react-hook-form + zod for form validation

## Responsive Design
- **Desktop (≥1024px):** both sidebars visible, collapsible
- **Tablet (768-1023px):** left sidebar collapsed by default, right sidebar hidden (toggle button)
- **Mobile (<768px):** no sidebars visible by default, hamburger toggles left sidebar as overlay, document icon toggles right sidebar as overlay, chat takes full width

## API Client (src/lib/api.ts)
Create a centralized API client:
- Base URL from env `NEXT_PUBLIC_API_URL`
- Auto-attach JWT from NextAuth session as Bearer token
- Response interceptors: handle 401 (redirect to login), 429 (show rate limit modal)
- SSE helper: function that connects to SSE endpoint and returns an async iterator of events
- Type-safe with TypeScript interfaces matching all backend schemas

## State Management
- Use React Query (TanStack Query) for server state (workspaces, documents, conversations, messages)
- Use React context for UI state (sidebar collapse, active conversation)
- Optimistic updates for: workspace creation, document deletion, conversation deletion

## Key Libraries to Install
```
npm install @tanstack/react-query next-themes sonner react-hook-form @hookform/resolvers zod lucide-react date-fns
```
shadcn/UI components needed: Button, Card, Dialog, AlertDialog, Input, Textarea, Select, Badge, Table, Tooltip, Popover, DropdownMenu, Avatar, Separator, Skeleton, ScrollArea, Sheet (for mobile sidebar)

## Tests
No frontend tests in V1 — focus on manual testing and visual QA.

## Implementation Notes
- All pages under `(app)/` route group use the authenticated layout
- Login page is outside the `(app)/` group (no sidebar)
- Use Next.js middleware to redirect unauthenticated users to /login
- Use Skeleton components while data is loading (not just spinners)
- All text content is in English (UI language)
- The chat SSE handling should use EventSource or a custom fetch-based SSE reader (EventSource doesn't support custom headers, so use fetch with ReadableStream)
- Citation badge colors: assign a consistent color from a palette based on document_id hash (so same document always gets the same color)
- Ensure the chat auto-scrolls to bottom only if user is already at bottom (don't force scroll if user scrolled up to read)
```

---

## Quick Reference

| Prompt | Focus | Key Deliverables |
|--------|-------|-------------------|
| 1 | Foundation | Monorepo, Docker Compose, DB schema, OAuth, workspace CRUD, login page |
| 2 | Documents | Upload, extraction (text + vision), chunking, embedding, Qdrant |
| 3 | Chat | RAG pipeline, streaming SSE, multi-doc citations, suggestions |
| 4 | Infra | Redis (rate limit + queue + cache), Loguru logging, retention |
| 5 | Admin | Logs table + metrics dashboard (backend + frontend) |
| 6 | Frontend | All screens, responsive, dark/light, empty states, full UX |
