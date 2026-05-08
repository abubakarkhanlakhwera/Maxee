"""Modes CRUD router — manage built-in and custom AI modes."""

import logging
import time
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from models.modes import ModeCreate, ModeUpdate, ModeResponse
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service
from services.built_in_modes import get_built_in_mode_prompt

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
    t0 = time.perf_counter()

    data = body.model_dump()
    data["quick_actions"] = [qa.model_dump() for qa in body.quick_actions]
    mode = await db.create_mode(user_id, data)
    if mode is None:
        raise HTTPException(status_code=500, detail="Failed to create mode")

    # Non-blocking tracing — fire-and-forget, never slows/blocks the response
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        ctx = await tracer.start_trace(
            name="mode_create",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_name": data.get("name"), "is_built_in": False},
            tags=["modes", "create"],
            metadata={"mode_id": mode.get("id"), "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode.get("id"), "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_create", exc_info=True)

    return mode


@router.put("/{mode_id}", response_model=ModeResponse)
async def update_mode(mode_id: str, body: ModeUpdate, user: dict = Depends(get_current_user)):
    """Update a mode. All modes (including built-in) are fully editable."""
    db = get_db()
    user_id = user["user_id"]
    t0 = time.perf_counter()

    data = body.model_dump(exclude_none=True)
    if "quick_actions" in data and data["quick_actions"] is not None:
        data["quick_actions"] = [qa.model_dump() if hasattr(qa, "model_dump") else qa for qa in data["quick_actions"]]

    mode = await db.update_mode(user_id, mode_id, data)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")

    # Non-blocking tracing
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        fields_updated = list(data.keys())
        ctx = await tracer.start_trace(
            name="mode_update",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_id": mode_id, "fields_updated": fields_updated},
            tags=["modes", "update"],
            metadata={"mode_id": mode_id, "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode_id, "fields_updated": fields_updated, "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_update", exc_info=True)

    return mode


@router.delete("/{mode_id}", status_code=204)
async def delete_mode(mode_id: str, user: dict = Depends(get_current_user)):
    """Delete any mode (including built-in)."""
    db = get_db()
    user_id = user["user_id"]
    t0 = time.perf_counter()

    existing = await db.get_mode(mode_id, user_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Mode not found")
    if existing.get("is_built_in"):
        raise HTTPException(
            status_code=400,
            detail="Built-in modes cannot be deleted. Disable them instead.",
        )

    deleted = await db.delete_mode(user_id, mode_id)
    if not deleted:
        raise HTTPException(status_code=500, detail="Failed to delete mode")

    # Non-blocking tracing
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        ctx = await tracer.start_trace(
            name="mode_delete",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_id": mode_id, "mode_name": existing.get("name")},
            tags=["modes", "delete"],
            metadata={"mode_id": mode_id, "was_built_in": existing.get("is_built_in", False), "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode_id, "deleted": True, "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_delete", exc_info=True)


# Built-in prompts live in services.built_in_modes to keep chat and display behavior in sync.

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

    # Check for user-customized system prompt first (takes priority over hardcoded)
    if mode.get("system_prompt_id"):
        sp = await db.get_system_prompt(mode["system_prompt_id"], user_id=user_id)
        if sp and sp.get("prompt"):
            return {
                "mode_id": mode_id,
                "system_prompt_id": mode["system_prompt_id"],
                "prompt": sp["prompt"],
                "is_built_in": mode.get("is_built_in", False),
            }

    # Fallback: shared built-in mode prompt.
    built_in_prompt = get_built_in_mode_prompt(mode) if mode.get("is_built_in") else None
    if built_in_prompt:
        return {
            "mode_id": mode_id,
            "system_prompt_id": None,
            "prompt": built_in_prompt,
            "is_built_in": True,
        }

    return {
        "mode_id": mode_id,
        "system_prompt_id": None,
        "prompt": "",
        "is_built_in": mode.get("is_built_in", False),
    }


@router.put("/{mode_id}/system-prompt")
async def set_mode_system_prompt(mode_id: str, body: SystemPromptBody, user: dict = Depends(get_current_user)):
    """Create or update the system prompt linked to a mode."""
    db = get_db()
    user_id = user["user_id"]

    mode = await db.get_mode(mode_id, user_id)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")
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
