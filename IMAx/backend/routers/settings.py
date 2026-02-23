"""User settings router — SQLite-first."""

import logging
from fastapi import APIRouter
from services.database_service import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def get_settings():
    """Get user settings (creates defaults on first access)."""
    db = get_db()
    settings = await db.get_or_create_settings()
    return settings


@router.patch("")
async def update_settings(body: dict):
    """Update user settings."""
    db = get_db()
    settings = await db.update_settings(body)
    return settings
