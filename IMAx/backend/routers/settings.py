"""User settings router — SQLite-first."""

import json
import logging
from fastapi import APIRouter, Depends
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def get_settings(user: dict = Depends(get_current_user)):
    """Get user settings (creates defaults on first access)."""
    db = get_db()
    settings = await db.get_or_create_settings(user_id=user["user_id"])
    # Parse extra_settings JSON string → dict for the frontend
    if "extra_settings" in settings and isinstance(settings["extra_settings"], str):
        try:
            settings["extra_settings"] = json.loads(settings["extra_settings"])
        except (json.JSONDecodeError, TypeError):
            settings["extra_settings"] = {}
    return settings


@router.patch("")
async def update_settings(body: dict, user: dict = Depends(get_current_user)):
    """Update user settings."""
    db = get_db()
    settings = await db.update_settings(body, user_id=user["user_id"])
    return settings
