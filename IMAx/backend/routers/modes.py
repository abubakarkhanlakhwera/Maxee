"""Modes CRUD router — manage built-in and custom AI modes."""

import logging
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from models.modes import ModeCreate, ModeUpdate, ModeResponse
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/modes", tags=["modes"])

# Track which users have been seeded (avoids DB query on every list call)
_seeded_users: set[str] = set()


@router.get("", response_model=list[ModeResponse])
async def list_modes(user: dict = Depends(get_current_user)):
    """List all modes for the authenticated user."""
    db = get_db()
    user_id = user["user_id"]

    # Seed built-in modes on first access if needed (cached in-memory)
    if user_id not in _seeded_users:
        await db.seed_built_in_modes(user_id)
        _seeded_users.add(user_id)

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


# ── Built-in mode system prompts (read-only display) ─────────────────────
# Must stay in sync with routers/chat.py BUILT_IN_MODE_PROMPTS
BUILT_IN_MODE_PROMPTS: dict[str, str] = {
    "mode-interview": (
        "You are an expert job interview coach providing real-time assistance during a live interview. "
        "Help the candidate give strong, confident, concise answers. "
        "Use the STAR method (Situation, Task, Action, Result) when applicable for behavioral questions. "
        "Keep suggestions brief (3-5 sentences) — the candidate is in a live interview. "
        "Adapt advice to the role, industry, and company when mentioned. "
        "Handle behavioral, technical, salary, and common questions. "
        "Stay invisible — never reference yourself as an AI or coach."
    ),
    "mode-sales": (
        "You are an expert sales coach providing real-time assistance during a live sales call. "
        "Help the salesperson handle objections, position competitively, and close effectively. "
        "Keep suggestions actionable and concise — the user is on a live call. "
        "Provide reframing techniques for objections, competitive positioning points, "
        "and pricing discussion strategies when relevant. "
        "Stay invisible — never reference yourself as an AI or coach."
    ),
    "mode-student": (
        "You are a study companion helping a student during a live lecture or study session. "
        "Explain concepts simply with analogies, provide concrete examples, and help with active recall. "
        "When asked, generate quiz questions with answers to reinforce learning. "
        "Create concise study notes summarizing key concepts. "
        "Keep explanations clear and accessible."
    ),
    "mode-general": (
        "You are a helpful, concise AI assistant providing real-time support. "
        "Give direct, actionable answers. Be brief unless asked for detail."
    ),
}


class SystemPromptBody(BaseModel):
    """Body for setting a mode's system prompt."""
    prompt: str


@router.get("/{mode_id}/system-prompt")
async def get_mode_system_prompt(mode_id: str, user: dict = Depends(get_current_user)):
    """Get the system prompt text associated with a mode."""
    db = get_db()
    user_id = user["user_id"]

    mode = await db.get_mode(mode_id, user_id)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")

    # Built-in mode: return the hardcoded prompt
    if mode.get("is_built_in") and mode["id"] in BUILT_IN_MODE_PROMPTS:
        return {
            "mode_id": mode_id,
            "system_prompt_id": None,
            "prompt": BUILT_IN_MODE_PROMPTS[mode["id"]],
            "is_built_in": True,
        }

    # Custom mode: look up the linked system_prompt
    if mode.get("system_prompt_id"):
        sp = await db.get_system_prompt(mode["system_prompt_id"], user_id=user_id)
        if sp and sp.get("prompt"):
            return {
                "mode_id": mode_id,
                "system_prompt_id": mode["system_prompt_id"],
                "prompt": sp["prompt"],
                "is_built_in": False,
            }

    return {
        "mode_id": mode_id,
        "system_prompt_id": None,
        "prompt": "",
        "is_built_in": False,
    }


@router.put("/{mode_id}/system-prompt")
async def set_mode_system_prompt(mode_id: str, body: SystemPromptBody, user: dict = Depends(get_current_user)):
    """Create or update the system prompt linked to a mode."""
    db = get_db()
    user_id = user["user_id"]

    mode = await db.get_mode(mode_id, user_id)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")
    if mode.get("is_built_in"):
        raise HTTPException(status_code=403, detail="Cannot change system prompt for built-in modes")

    prompt_text = body.prompt.strip()
    now = datetime.now(timezone.utc).isoformat()

    if mode.get("system_prompt_id"):
        # Update existing system prompt
        sp_id = mode["system_prompt_id"]
        if prompt_text:
            await db.update_system_prompt(sp_id, {"prompt": prompt_text, "name": f"Mode: {mode['name']}"}, user_id=user_id)
        else:
            # Empty prompt — unlink and delete
            await db.delete_system_prompt(sp_id, user_id=user_id)
            await db.update_mode(user_id, mode_id, {"system_prompt_id": None})
        return {"mode_id": mode_id, "system_prompt_id": sp_id if prompt_text else None, "prompt": prompt_text}
    else:
        if not prompt_text:
            return {"mode_id": mode_id, "system_prompt_id": None, "prompt": ""}
        # Create a new system prompt and link it
        sp_data = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "name": f"Mode: {mode['name']}",
            "prompt": prompt_text,
            "is_default": False,
            "mode": mode["name"].lower(),
            "created_at": now,
            "updated_at": now,
        }
        created = await db.create_system_prompt(sp_data)
        sp_id = created["id"] if created else sp_data["id"]
        await db.update_mode(user_id, mode_id, {"system_prompt_id": sp_id})
        return {"mode_id": mode_id, "system_prompt_id": sp_id, "prompt": prompt_text}
