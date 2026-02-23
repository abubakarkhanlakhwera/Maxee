"""Sync router — test connection, trigger sync, get status."""

import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.sync_service import get_sync_service
from services.database_service import get_db
from services.supabase_service import create_supabase_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/sync", tags=["sync"])


class TestConnectionRequest(BaseModel):
    supabase_url: str
    supabase_anon_key: str


@router.post("/test-connection")
async def test_connection(body: TestConnectionRequest):
    """Test Supabase connection with provided credentials."""
    try:
        client = create_supabase_client(body.supabase_url, body.supabase_anon_key)

        # Try to list tables by querying a known table
        tables_found = 0
        test_tables = [
            "conversations", "messages", "system_prompts",
            "provider_configs", "user_settings", "api_key_pool", "cost_logs",
        ]

        for table in test_tables:
            try:
                client.table(table).select("id").limit(1).execute()
                tables_found += 1
            except Exception:
                logger.debug("Table %s not found in Supabase", table)

        # Extract project ref from URL
        project_ref = body.supabase_url.replace("https://", "").split(".")[0]

        return {
            "connected": True,
            "project_ref": project_ref,
            "tables_found": tables_found,
        }
    except Exception as e:
        logger.warning(f"Connection test failed: {e}")
        return {
            "connected": False,
            "error": str(e),
        }


@router.post("/trigger")
async def trigger_sync():
    """Manually trigger a sync cycle (push + pull)."""
    sync = get_sync_service()

    if not sync._supabase:
        raise HTTPException(400, "Sync not configured — set Supabase URL and key in settings first")

    try:
        result = await sync.sync_cycle()
        return result
    except Exception as e:
        logger.error(f"Manual sync trigger failed: {e}")
        raise HTTPException(500, f"Sync failed: {str(e)}")


@router.get("/status")
async def get_sync_status():
    """Get current sync status."""
    sync = get_sync_service()
    db = get_db()

    queue_depth = await db.get_sync_queue_depth()

    # Count pending items per table
    pending_items = await db.get_pending_sync_items(limit=1000)
    pending_tables = {}
    for item in pending_items:
        table = item["table_name"]
        pending_tables[table] = pending_tables.get(table, 0) + 1

    # Calculate next sync time
    next_sync_at = None
    if sync.is_running and sync.last_sync_at:
        from datetime import datetime, timedelta, timezone
        try:
            last = datetime.fromisoformat(sync.last_sync_at)
            next_dt = last + timedelta(seconds=sync._interval_sec)
            next_sync_at = next_dt.isoformat()
        except (ValueError, TypeError):
            logger.debug("Could not compute next_sync_at from %s", sync.last_sync_at)

    return {
        "enabled": sync.is_running,
        "last_sync_at": sync.last_sync_at,
        "queue_depth": queue_depth,
        "pending_tables": pending_tables,
        "next_sync_at": next_sync_at,
    }
