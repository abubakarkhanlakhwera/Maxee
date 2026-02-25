"""System prompts router — SQLite-first."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from models.provider import (
    SystemPromptCreate,
    SystemPromptUpdate,
    SystemPromptResponse,
)
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/system-prompts", tags=["system-prompts"])


@router.get("")
async def list_system_prompts(user: dict = Depends(get_current_user)):
    """List all system prompts."""
    db = get_db()
    prompts = await db.list_system_prompts(user_id=user["user_id"])
    return {"prompts": prompts}


@router.post("")
async def create_system_prompt(body: SystemPromptCreate, user: dict = Depends(get_current_user)):
    """Create a new system prompt."""
    db = get_db()
    data = body.model_dump()
    data["user_id"] = user["user_id"]
    prompt = await db.create_system_prompt(data)
    return prompt


@router.get("/{prompt_id}")
async def get_system_prompt(prompt_id: str, user: dict = Depends(get_current_user)):
    """Get a specific system prompt."""
    db = get_db()
    prompt = await db.get_system_prompt(prompt_id, user_id=user["user_id"])
    if not prompt:
        raise HTTPException(404, "System prompt not found")
    return prompt


@router.patch("/{prompt_id}")
async def update_system_prompt(prompt_id: str, body: SystemPromptUpdate, user: dict = Depends(get_current_user)):
    """Update a system prompt."""
    db = get_db()
    data = body.model_dump(exclude_none=True)
    if not data:
        raise HTTPException(400, "No fields to update")
    prompt = await db.update_system_prompt(prompt_id, data, user_id=user["user_id"])
    if not prompt:
        raise HTTPException(404, "System prompt not found")
    return prompt


@router.delete("/{prompt_id}")
async def delete_system_prompt(prompt_id: str, user: dict = Depends(get_current_user)):
    """Delete a system prompt."""
    db = get_db()
    deleted = await db.delete_system_prompt(prompt_id, user_id=user["user_id"])
    if not deleted:
        raise HTTPException(404, "System prompt not found")
    return {"deleted": True}
