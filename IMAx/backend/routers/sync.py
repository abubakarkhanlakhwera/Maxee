"""Sync router — test connection, trigger sync, get status, start/stop."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.sync_service import get_sync_service, SYNCABLE_TABLES
from services.database_service import get_db
from services.supabase_service import create_supabase_client, get_supabase_from_settings
from services.auth_middleware import get_current_user
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/sync", tags=["sync"])


async def _backfill_unsynced(db, user_id: str | None) -> int:
    """Enqueue any 'local_only' records so they get pushed on the first sync cycle.
    Deduplicates against existing sync_queue entries to avoid bloat.
    Also claims orphaned user_settings rows (user_id IS NULL) for this user."""
    if not user_id:
        return 0

    # Claim orphaned user_settings (created before auth) so they get synced
    try:
        await db.db.execute(
            "UPDATE user_settings SET user_id = ?, updated_at = datetime('now') "
            "WHERE user_id IS NULL OR user_id = ''",
            (user_id,),
        )
        await db.db.commit()
    except Exception as e:
        logger.debug("Orphan claim during backfill: %s", e)

    # First, clear out any stale failed items for this user so they can be retried fresh
    try:
        await db.db.execute(
            "DELETE FROM sync_queue WHERE retry_count >= max_retries AND user_id = ?",
            (user_id,),
        )
        await db.db.commit()
    except Exception as e:
        logger.debug("Failed to clear stale sync items: %s", e)

    # Get existing queue entries for this user to skip duplicates
    existing = set()
    try:
        cursor = await db.db.execute(
            "SELECT table_name || ':' || record_id || ':' || operation as key "
            "FROM sync_queue WHERE user_id = ?",
            (user_id,),
        )
        rows = await cursor.fetchall()
        existing = {row[0] for row in rows}
    except Exception:
        pass

    count = 0
    for table in SYNCABLE_TABLES:
        try:
            cursor = await db.db.execute(
                f"SELECT id FROM {table} WHERE sync_status = 'local_only' AND user_id = ?",
                (user_id,),
            )
            rows = await cursor.fetchall()
            for row in rows:
                key = f"{table}:{row['id']}:INSERT"
                if key not in existing:
                    await db.enqueue_sync(table, row["id"], "INSERT", user_id=user_id)
                    existing.add(key)
                    count += 1
        except Exception as e:
            # Some tables may not have user_id column — skip gracefully
            logger.debug("Backfill skip %s: %s", table, e)
    if count:
        await db.db.commit()
    return count


class TestConnectionRequest(BaseModel):
    supabase_url: str
    supabase_anon_key: str


@router.post("/test-connection")
async def test_connection(body: TestConnectionRequest, user: dict = Depends(get_current_user)):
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
async def trigger_sync(user: dict = Depends(get_current_user)):
    """Manually trigger a sync cycle (push + pull)."""
    sync = get_sync_service()

    if not sync._supabase:
        raise HTTPException(400, "Sync not configured — set Supabase URL and key in settings first")

    try:
        result = await sync.sync_cycle(user_id=user["user_id"], access_token=user["access_token"])
        return result
    except Exception as e:
        logger.error(f"Manual sync trigger failed: {e}")
        raise HTTPException(500, f"Sync failed: {str(e)}")


@router.get("/status")
async def get_sync_status(user: dict = Depends(get_current_user)):
    """Get current sync status."""
    sync = get_sync_service()
    db = get_db()
    uid = user.get("user_id", "")

    queue_depth = await db.get_sync_queue_depth()

    # Count pending items per table (scoped to current user)
    pending_items = await db.get_pending_sync_items(limit=1000, user_id=uid)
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


@router.post("/start")
async def start_sync(user: dict = Depends(get_current_user)):
    """Start the background sync service. Called automatically after authentication."""
    sync = get_sync_service()
    db = get_db()

    if sync.is_running:
        return {"status": "already_running", "message": "Sync is already running"}

    # Use env-configured Supabase credentials
    url = settings.supabase_url
    key = settings.supabase_anon_key
    if not url or not key:
        raise HTTPException(400, "Supabase not configured — set SUPABASE_URL and SUPABASE_ANON_KEY")

    try:
        # Prefer service_role_key if available for long-lived desktop sync.
        # Sync service enforces explicit user_id scoping on push/pull operations.
        sync_key = settings.supabase_service_role_key or key
        client = get_supabase_from_settings(url, sync_key)
        sync.configure(client, settings.supabase_sync_interval_sec)
        sync._user_id = user.get("user_id")
        sync._access_token = user.get("access_token")
        db._sync_enabled = True

        # Backfill: enqueue any local_only records created before sync was
        # enabled so they get pushed on the first cycle.
        backfilled = await _backfill_unsynced(db, user.get("user_id"))

        await sync.start()
        logger.info(
            "Sync service started via API (user=%s, backfilled=%d)",
            user.get("user_id"), backfilled,
        )
        return {"status": "started", "message": "Sync service started", "backfilled": backfilled}
    except Exception as e:
        logger.error("Failed to start sync service: %s", e)
        raise HTTPException(500, f"Failed to start sync: {str(e)}")


@router.post("/stop")
async def stop_sync(user: dict = Depends(get_current_user)):
    """Stop the background sync service."""
    sync = get_sync_service()
    db = get_db()

    if not sync.is_running:
        return {"status": "already_stopped", "message": "Sync is not running"}

    await sync.stop()
    db._sync_enabled = False
    logger.info("Sync service stopped via API (user=%s)", user.get("user_id"))
    return {"status": "stopped", "message": "Sync service stopped"}
