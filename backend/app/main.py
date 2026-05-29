import uuid
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.database import engine
from app.models import *  # noqa: F401


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.services.redis_service import get_redis, close_redis
    from app.services.queue_service import document_worker
    from app.tasks.log_cleanup import schedule_log_cleanup
    from app.logging.setup import setup_logging

    setup_logging()
    await get_redis()

    worker_task = asyncio.create_task(document_worker())
    cleanup_task = asyncio.create_task(schedule_log_cleanup())

    yield

    worker_task.cancel()
    cleanup_task.cancel()
    await close_redis()
    await engine.dispose()


app = FastAPI(title="Lexio API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://frontend:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.middleware.rate_limit import RateLimitMiddleware  # noqa: E402
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "request_id": getattr(request.state, "request_id", None)},
    )


from app.api import auth, workspaces, documents, chat, admin, suggestions  # noqa: E402

app.include_router(auth.router)
app.include_router(workspaces.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(suggestions.router)
app.include_router(admin.router)


@app.get("/health")
async def health():
    return {"status": "ok"}
