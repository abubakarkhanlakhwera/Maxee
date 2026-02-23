"""System prompts router — SQLite-first."""

import logging
from fastapi import APIRouter, HTTPException
from models.provider import (
    SystemPromptCreate,
    SystemPromptUpdate,
    SystemPromptResponse,
)
from services.database_service import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/system-prompts", tags=["system-prompts"])


@router.get("")
async def list_system_prompts():
    """List all system prompts."""
    db = get_db()
    prompts = await db.list_system_prompts()
    return {"prompts": prompts}


@router.post("")
async def create_system_prompt(body: SystemPromptCreate):
    """Create a new system prompt."""
    db = get_db()
    data = body.model_dump()
    prompt = await db.create_system_prompt(data)
    return prompt


@router.get("/{prompt_id}")
async def get_system_prompt(prompt_id: str):
    """Get a specific system prompt."""
    db = get_db()
    prompt = await db.get_system_prompt(prompt_id)
    if not prompt:
        raise HTTPException(404, "System prompt not found")
    return prompt


@router.patch("/{prompt_id}")
async def update_system_prompt(prompt_id: str, body: SystemPromptUpdate):
    """Update a system prompt."""
    db = get_db()
    data = body.model_dump(exclude_none=True)
    if not data:
        raise HTTPException(400, "No fields to update")
    prompt = await db.update_system_prompt(prompt_id, data)
    if not prompt:
        raise HTTPException(404, "System prompt not found")
    return prompt


@router.delete("/{prompt_id}")
async def delete_system_prompt(prompt_id: str):
    """Delete a system prompt."""
    db = get_db()
    deleted = await db.delete_system_prompt(prompt_id)
    if not deleted:
        raise HTTPException(404, "System prompt not found")
    return {"deleted": True}
