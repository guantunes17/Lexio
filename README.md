# Lexio

AI-powered document chat with multi-document reasoning. Upload PDFs, DOCX, TXT, and CSV files, then ask questions that cross-reference multiple sources with inline citations.

## Stack

| Layer | Tech |
|---|---|
| Backend | Python 3.12, FastAPI (async) |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/UI |
| Database | PostgreSQL 16 |
| Vector DB | Qdrant |
| Cache/Queue | Redis 7 |
| Auth | OAuth 2.0 via NextAuth.js (Google + GitHub) |

## Quick Start

```bash
# 1. Copy and fill environment variables
cp .env.example .env
# Edit .env — set OPENAI_API_KEY and OAuth credentials at minimum

# 2. Start all services
docker-compose up --build

# 3. Run database migrations (first time only)
docker-compose exec backend alembic upgrade head

# Frontend: http://localhost:3000
# Backend API docs: http://localhost:8000/docs
```

## Project Structure

```
lexio/
├── backend/          # FastAPI app
│   ├── app/
│   │   ├── api/      # Route handlers
│   │   ├── models/   # SQLAlchemy models
│   │   ├── schemas/  # Pydantic schemas
│   │   ├── services/ # Business logic
│   │   ├── middleware/
│   │   ├── logging/
│   │   └── tasks/
│   ├── alembic/      # DB migrations
│   └── tests/
├── frontend/         # Next.js app
│   └── src/
│       ├── app/      # Pages (App Router)
│       ├── components/
│       ├── lib/      # API client, auth config
│       ├── hooks/
│       └── types/
└── docker-compose.yml
```

## Features

- **Multi-document RAG** — answers cross-reference multiple uploaded documents with `[Source: ...]` citations
- **Vision fallback** — scanned PDFs processed via GPT-4o Vision
- **Streaming chat** — SSE token-by-token streaming with citation display
- **Rate limiting** — Redis token bucket per user/endpoint category
- **Processing queue** — controlled concurrency via Redis list queue
- **Response cache** — 1-hour cache with workspace-scoped invalidation
- **Admin dashboard** — filterable log table, metrics overview, cost estimation, 7-day activity charts
- **Dark/light mode** — system preference default with manual override

## Running Tests

```bash
docker-compose exec backend pytest tests/ -v
```

## Environment Variables

See `.env.example` for all required variables. Key ones:

- `OPENAI_API_KEY` — required for embeddings, chat, and vision
- `GOOGLE_CLIENT_ID/SECRET` — for Google OAuth
- `GITHUB_CLIENT_ID/SECRET` — for GitHub OAuth
- `NEXTAUTH_SECRET` — random secret for NextAuth session signing
- `JWT_SECRET_KEY` — random secret for backend JWT signing
- `ADMIN_EMAIL` — email that gets auto-promoted to admin on signup
