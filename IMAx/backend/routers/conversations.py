"""Conversation history router — SQLite-first with soft-delete."""

import logging
from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional
from models.chat import (
    ConversationCreate,
    ConversationUpdate,
    ConversationResponse,
    MessageResponse,
)
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.supabase_read_service import select_rows, upsert_row, patch_rows, SupabaseReadError
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _supabase_reads_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


@router.get("")
async def list_conversations(
    search: Optional[str] = None,
    archived: Optional[bool] = None,
    pinned: Optional[bool] = None,
    limit: int = Query(50, le=200),
    offset: int = 0,
    user: dict = Depends(get_current_user),
):
    """List all conversations, optionally filtered (excludes soft-deleted)."""
    if _supabase_reads_enabled():
        try:
            params = {
                "select": "*",
                "user_id": f"eq.{user['user_id']}",
                "deleted_at": "is.null",
                "order": "updated_at.desc",
                "limit": str(limit),
                "offset": str(offset),
            }
            if pinned is not None:
                params["pinned"] = f"eq.{str(pinned).lower()}"
            if archived is not None:
                params["archived"] = f"eq.{str(archived).lower()}"
            if search:
                params["title"] = f"ilike.*{search}*"
            conversations = await select_rows(
                "conversations",
                access_token=user["access_token"],
                params=params,
            )
            return {"conversations": conversations, "count": len(conversations)}
        except SupabaseReadError as e:
            logger.warning("Supabase list_conversations failed, falling back to SQLite: %s", e)

    db = get_db()
    conversations = await db.list_conversations(
        user_id=user["user_id"],
        pinned=pinned,
        archived=archived,
        search=search,
        limit=limit,
        offset=offset,
    )
    return {"conversations": conversations, "count": len(conversations)}


@router.post("")
async def create_conversation(body: ConversationCreate, user: dict = Depends(get_current_user)):
    """Create a new conversation."""
    db = get_db()
    data = body.model_dump(exclude_none=True)
    data["user_id"] = user["user_id"]
    conv = await db.create_conversation(data)
    if _supabase_reads_enabled():
        try:
            await upsert_row("conversations", access_token=user["access_token"], data=data)
        except SupabaseReadError as e:
            logger.debug("Supabase create_conversation failed: %s", e)
    return conv


@router.get("/{conversation_id}")
async def get_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    """Get a specific conversation with its messages."""
    if _supabase_reads_enabled():
        try:
            conv_rows = await select_rows(
                "conversations",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "id": f"eq.{conversation_id}",
                    "user_id": f"eq.{user['user_id']}",
                    "deleted_at": "is.null",
                    "limit": "1",
                },
            )
            if not conv_rows:
                raise HTTPException(404, "Conversation not found")
            messages = await select_rows(
                "messages",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "conversation_id": f"eq.{conversation_id}",
                    "user_id": f"eq.{user['user_id']}",
                    "deleted_at": "is.null",
                    "order": "created_at.asc",
                },
            )
            return {"conversation": conv_rows[0], "messages": messages}
        except HTTPException:
            raise
        except SupabaseReadError as e:
            logger.warning("Supabase get_conversation failed, falling back to SQLite: %s", e)

    db = get_db()
    conv = await db.get_conversation(conversation_id, user_id=user["user_id"])
    if not conv:
        raise HTTPException(404, "Conversation not found")
    messages = await db.list_messages(conversation_id, user_id=user["user_id"])
    return {"conversation": conv, "messages": messages}


@router.patch("/{conversation_id}")
async def update_conversation(conversation_id: str, body: ConversationUpdate, user: dict = Depends(get_current_user)):
    """Update conversation title, pin/archive status."""
    db = get_db()
    data = body.model_dump(exclude_none=True)
    if not data:
        raise HTTPException(400, "No fields to update")
    conv = await db.update_conversation(conversation_id, data, user_id=user["user_id"])
    if not conv:
        raise HTTPException(404, "Conversation not found")
    if _supabase_reads_enabled():
        try:
            await patch_rows(
                "conversations",
                access_token=user["access_token"],
                filters={"id": f"eq.{conversation_id}", "user_id": f"eq.{user['user_id']}"},
                data=data,
            )
        except SupabaseReadError as e:
            logger.debug("Supabase update_conversation failed: %s", e)
    return conv


@router.delete("/{conversation_id}")
async def delete_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    """Soft-delete a conversation and its messages (sets deleted_at)."""
    db = get_db()
    result = await db.soft_delete_conversation(conversation_id, user_id=user["user_id"])
    if not result:
        raise HTTPException(404, "Conversation not found")
    if _supabase_reads_enabled():
        from datetime import datetime, timezone
        now = datetime.now(timezone.utc).isoformat()
        try:
            await patch_rows(
                "conversations",
                access_token=user["access_token"],
                filters={"id": f"eq.{conversation_id}", "user_id": f"eq.{user['user_id']}"},
                data={"deleted_at": now},
            )
        except SupabaseReadError as e:
            logger.debug("Supabase delete_conversation failed: %s", e)
    return {"deleted": True}


@router.get("/{conversation_id}/messages")
async def get_messages(
    conversation_id: str,
    limit: int = Query(100, le=500),
    offset: int = 0,
    user: dict = Depends(get_current_user),
):
    """Get messages for a conversation."""
    if _supabase_reads_enabled():
        try:
            messages = await select_rows(
                "messages",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "conversation_id": f"eq.{conversation_id}",
                    "user_id": f"eq.{user['user_id']}",
                    "deleted_at": "is.null",
                    "order": "created_at.asc",
                    "limit": str(limit),
                    "offset": str(offset),
                },
            )
            return {"messages": messages}
        except SupabaseReadError as e:
            logger.warning("Supabase get_messages failed, falling back to SQLite: %s", e)

    db = get_db()
    messages = await db.list_messages(conversation_id, user_id=user["user_id"])
    # Apply pagination in-memory since list_messages returns all
    paginated = messages[offset : offset + limit]
    return {"messages": paginated}


@router.post("/{conversation_id}/export")
async def export_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    """Export conversation as markdown."""
    db = get_db()
    conv = await db.get_conversation(conversation_id, user_id=user["user_id"])
    if not conv:
        raise HTTPException(404, "Conversation not found")

    messages = await db.list_messages(conversation_id, user_id=user["user_id"])

    md = f"# {conv['title']}\n\n"
    md += f"*Created: {conv['created_at']}*\n\n"
    md += f"*Model: {conv.get('model', 'N/A')} | Provider: {conv.get('provider_key', 'N/A')}*\n\n"
    md += "---\n\n"

    total_cost = 0.0
    total_tokens = 0

    for msg in messages:
        role_label = "**You**" if msg["role"] == "user" else "**Assistant**"
        md += f"{role_label}:\n\n{msg['content']}\n\n"

        if msg.get("cost_usd"):
            total_cost += float(msg["cost_usd"])
        if msg.get("input_tokens"):
            total_tokens += msg["input_tokens"]
        if msg.get("output_tokens"):
            total_tokens += msg["output_tokens"]

        md += "---\n\n"

    md += f"\n*Total tokens: {total_tokens:,} | Total cost: ${total_cost:.6f}*\n"

    return {"markdown": md, "title": conv["title"]}
