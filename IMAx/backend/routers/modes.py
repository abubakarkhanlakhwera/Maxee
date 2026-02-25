"""Modes CRUD router — manage built-in and custom AI modes."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from models.modes import ModeCreate, ModeUpdate, ModeResponse
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/modes", tags=["modes"])


@router.get("", response_model=list[ModeResponse])
async def list_modes(user: dict = Depends(get_current_user)):
    """List all modes for the authenticated user."""
    db = get_db()
    user_id = user["user_id"]

    # Seed built-in modes on first access if needed
    await db.seed_built_in_modes(user_id)

    modes = await db.get_modes(user_id)
    return modes


@router.post("", response_model=ModeResponse, status_code=201)
async def create_mode(body: ModeCreate, user: dict = Depends(get_current_user)):
    """Create a new custom mode."""
    db = get_db()
    user_id = user["user_id"]

    data = body.model_dump()
    data["quick_actions"] = [qa.model_dump() for qa in body.quick_actions]
    mode = await db.create_mode(user_id, data)
    if mode is None:
        raise HTTPException(status_code=500, detail="Failed to create mode")
    return mode


@router.put("/{mode_id}", response_model=ModeResponse)
async def update_mode(mode_id: str, body: ModeUpdate, user: dict = Depends(get_current_user)):
    """Update a mode. Built-in modes only allow is_active and sort_order changes."""
    db = get_db()
    user_id = user["user_id"]

    data = body.model_dump(exclude_none=True)
    if "quick_actions" in data and data["quick_actions"] is not None:
        data["quick_actions"] = [qa.model_dump() if hasattr(qa, "model_dump") else qa for qa in data["quick_actions"]]

    mode = await db.update_mode(user_id, mode_id, data)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")
    return mode


@router.delete("/{mode_id}", status_code=204)
async def delete_mode(mode_id: str, user: dict = Depends(get_current_user)):
    """Delete a custom mode. Returns 403 for built-in modes."""
    db = get_db()
    user_id = user["user_id"]

    existing = await db.get_mode(mode_id, user_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Mode not found")
    if existing["is_built_in"]:
        raise HTTPException(status_code=403, detail="Built-in modes cannot be deleted")

    deleted = await db.delete_mode(user_id, mode_id)
    if not deleted:
        raise HTTPException(status_code=500, detail="Failed to delete mode")
