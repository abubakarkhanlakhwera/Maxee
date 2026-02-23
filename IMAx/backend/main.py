"""
IMAx Backend - FastAPI Server
Free, open-source AI assistant with comprehensive logging and cost tracking.
"""

import logging
import os
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config.settings import settings
from services.database_service import init_db, close_db, get_db
from routers import (
    chat_router,
    conversations_router,
    system_prompts_router,
    providers_router,
    logs_router,
    settings_router,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: init SQLite. Shutdown: close connection."""
    logger.info("Starting IMAx backend...")
    await init_db(settings.sqlite_path)
    logger.info("SQLite database ready.")
    yield
    logger.info("Shutting down IMAx backend...")
    await close_db()
    logger.info("Shutdown complete.")


app = FastAPI(
    title="IMAx API",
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


@app.get("/")
async def root():
    return {
        "name": "IMAx",
        "version": "0.1.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    db = get_db()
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
            "connected": False,  # Updated in US2 when sync service is added
            "url": settings.supabase_url or None,
        },
        "sync": {
            "queue_depth": queue_depth,
            "last_sync_at": None,  # Updated in US2
            "enabled": settings.supabase_sync_enabled,
        },
    }


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=True,
    )
