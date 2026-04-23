"""System prompts router — Supabase-first with SQLite fallback."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from models.provider import (
    SystemPromptCreate,
    SystemPromptUpdate,
    SystemPromptResponse,
)
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.supabase_read_service import select_rows, SupabaseReadError
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/system-prompts", tags=["system-prompts"])


def _supabase_reads_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


@router.get("")
async def list_system_prompts(user: dict = Depends(get_current_user)):
    """List all system prompts."""
    if _supabase_reads_enabled():
        try:
            prompts = await select_rows(
                "system_prompts",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "user_id": f"eq.{user['user_id']}",
                    "order": "updated_at.desc",
                },
            )
            return {"prompts": prompts}
        except SupabaseReadError as e:
            logger.warning("Supabase list_system_prompts failed, falling back to SQLite: %s", e)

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
    if _supabase_reads_enabled():
        try:
            rows = await select_rows(
                "system_prompts",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "id": f"eq.{prompt_id}",
                    "user_id": f"eq.{user['user_id']}",
                    "limit": "1",
                },
            )
            if not rows:
                raise HTTPException(404, "System prompt not found")
            return rows[0]
        except HTTPException:
            raise
        except SupabaseReadError as e:
            logger.warning("Supabase get_system_prompt failed, falling back to SQLite: %s", e)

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
