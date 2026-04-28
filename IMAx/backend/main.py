"""
maxee Backend - FastAPI Server
Free, open-source AI assistant with comprehensive logging and cost tracking.
"""

import logging
import os
import sys
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Ensure backend/ is on sys.path so internal imports resolve
# regardless of whether uvicorn is invoked from IMAx/ or backend/
_backend_dir = os.path.dirname(os.path.abspath(__file__))
if _backend_dir not in sys.path:
    sys.path.insert(0, _backend_dir)

from config.settings import settings
from services.database_service import init_db, close_db, get_db
from services.sync_service import get_sync_service
from services.supabase_service import get_supabase_from_settings
from services.logging_service import setup_logging
from routers import (
    chat_router,
    conversations_router,
    system_prompts_router,
    providers_router,
    logs_router,
    settings_router,
    promo_router,
)
from routers.auth import router as auth_router
from routers.sync import router as sync_router

# Initialize structured logging (replaces basicConfig)
setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: init SQLite, optionally start sync. Shutdown: stop sync, close db."""
    logger.info("Starting maxee backend...")
    await init_db(settings.sqlite_path)
    logger.info("SQLite database ready.")

    # Pre-configure sync service if Supabase credentials are available.
    # Actual polling starts when a user authenticates (POST /api/sync/start).
    # Prefer service_role_key if available for long-lived desktop sync.
    # Sync operations are explicitly user-scoped in SyncService.
    sync_service = get_sync_service()
    db = get_db()
    if settings.supabase_url and settings.supabase_anon_key:
        try:
            sync_key = settings.supabase_service_role_key or settings.supabase_anon_key
            client = get_supabase_from_settings(settings.supabase_url, sync_key)
            sync_service.configure(client, settings.supabase_sync_interval_sec)
            logger.info("Supabase sync pre-configured — will start when user authenticates.")
        except Exception as e:
            logger.warning("Failed to pre-configure sync service: %s. Running in offline-only mode.", e)
    else:
        logger.info("Supabase credentials not set — running in offline-only mode.")

    yield

    logger.info("Shutting down maxee backend...")
    if sync_service.is_running:
        await sync_service.stop()
        logger.info("Sync service stopped.")
    await close_db()
    logger.info("Shutdown complete.")


app = FastAPI(
    title="maxee API",
    description="Free, open-source AI assistant backend with local SQLite storage and optional Supabase cloud sync.",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(chat_router)
app.include_router(conversations_router)
app.include_router(system_prompts_router)
app.include_router(providers_router)
app.include_router(logs_router)
app.include_router(settings_router)
app.include_router(promo_router)
app.include_router(auth_router)
app.include_router(sync_router)

from routers.meetings import router as meetings_router
app.include_router(meetings_router)

from routers.transcribe import router as transcribe_router
app.include_router(transcribe_router)

from routers.tts import router as tts_router
app.include_router(tts_router)

from routers.traces import router as traces_router
app.include_router(traces_router)

from routers.profile import router as profile_router
app.include_router(profile_router)

from routers.modes import router as modes_router
app.include_router(modes_router)


@app.get("/")
async def root():
    return {
        "name": "maxee",
        "version": "0.1.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    db = get_db()
    sync = get_sync_service()
    queue_depth = await db.get_sync_queue_depth()
    return {
        "status": "ok",
        "sqlite": {
            "connected": db._db is not None,
            "path": db.sqlite_path,
            "size_bytes": db.get_db_size(),
        },
        "supabase": {
            "configured": bool(settings.supabase_url and settings.supabase_anon_key),
            "connected": sync.is_running,
            "url": settings.supabase_url or None,
        },
        "sync": {
            "queue_depth": queue_depth,
            "last_sync_at": sync.last_sync_at if sync.last_sync_at else None,
            "enabled": sync.is_running,
        },
    }


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=True,
    )
