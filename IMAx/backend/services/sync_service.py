"""
SyncService — Background bidirectional sync engine for IMAx.

Handles push (local → Supabase), pull (Supabase → local), and conflict
resolution (last-write-wins via updated_at timestamps).

Runs as an asyncio background task with configurable polling interval.
"""

import asyncio
import json
import logging
import time
from datetime import datetime, timezone
from typing import Optional

from supabase import Client

logger = logging.getLogger(__name__)

# Tables that participate in sync (order matters for FK constraints).
SYNCABLE_TABLES = [
    "conversations",
    "messages",
    "system_prompts",
    "provider_configs",
    "user_settings",
    "api_key_pool",
    "cost_logs",
    "modes",
    "traces",
    "spans",
    "feedback",
]

# Push order: parent tables before children to satisfy FK constraints.
# conversations must be pushed before messages and cost_logs.
# system_prompts must be pushed before modes (FK system_prompt_id).
_PUSH_ORDER = {t: i for i, t in enumerate([
    "conversations",     # parent — referenced by messages, cost_logs
    "system_prompts",    # parent — referenced by modes
    "messages",          # child of conversations
    "cost_logs",         # child of conversations
    "provider_configs",
    "user_settings",
    "api_key_pool",
    "modes",             # child of system_prompts
    "traces",            # observability — synced to Supabase
    "spans",             # child of traces
    "feedback",          # child of traces
])}

# Columns to exclude from Supabase upsert (local-only metadata or SQLite-only).
# supabase_url / supabase_anon_key / supabase_sync_interval_sec exist only in
# the local SQLite user_settings table and must NOT be sent to Supabase.
EXCLUDED_COLUMNS = {
    "sync_status",
    "supabase_url",
    "supabase_anon_key",
    "supabase_sync_interval_sec",
    "supabase_sync_enabled",        # legacy column in old SQLite DBs
}

# Tables whose remote 404 (PGRST205 — table not found) we've already warned about.
# Avoids log-spam when a migration hasn't been applied to Supabase yet.
_warned_missing_tables: set[str] = set()


def _is_table_not_found(exc: Exception) -> bool:
    """Return True if the Supabase/PostgREST error is 'table not found'."""
    msg = str(exc)
    return "PGRST205" in msg or "Could not find the table" in msg


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SyncService:
    """
    Background sync engine: polls sync_queue, pushes to Supabase,
    pulls remote changes, resolves conflicts with last-write-wins.
    """

    def __init__(self):
        self._task: Optional[asyncio.Task] = None
        self._running: bool = False
        self._last_sync_at: Optional[str] = None
        self._supabase: Optional[Client] = None
        self._interval_sec: int = 30
        self._user_id: Optional[str] = None
        self._access_token: Optional[str] = None

    @property
    def last_sync_at(self) -> Optional[str]:
        return self._last_sync_at

    @property
    def is_running(self) -> bool:
        return self._running

    def configure(self, supabase_client: Client, interval_sec: int = 30):
        """Configure the sync engine with a Supabase client."""
        self._supabase = supabase_client
        self._interval_sec = interval_sec
        logger.info(f"SyncService configured (interval={interval_sec}s)")

    # ══════════════════════════════════════════════════════════════════════
    # PUSH — local → Supabase
    # ══════════════════════════════════════════════════════════════════════

    async def push(self, client: Optional[Client] = None) -> dict:
        """
        Dequeue pending sync items and upsert/delete in Supabase.
        Only processes items belonging to the current user.
        Returns: {"pushed": int, "errors": list[str]}
        """
        from services.database_service import get_db

        sb = client or self._supabase
        if not sb:
            return {"pushed": 0, "errors": ["Supabase not configured"]}

        user_id = self._user_id or ""
        if not user_id:
            return {"pushed": 0, "errors": ["No user_id — skipping push"]}

        db = get_db()
        items = await db.get_pending_sync_items(limit=100, user_id=user_id)
        # Sort by FK dependency order so parent rows are pushed before children
        items.sort(key=lambda it: _PUSH_ORDER.get(it["table_name"], 999))
        pushed = 0
        errors = []

        for item in items:
            table = item["table_name"]
            record_id = item["record_id"]
            operation = item["operation"]

            try:
                if operation == "DELETE":
                    # For soft-delete tables, we upsert the deleted_at field
                    if table in ("conversations", "messages"):
                        cursor = await db.db.execute(
                            f"SELECT * FROM {table} WHERE id = ? AND user_id = ?",
                            (record_id, user_id),
                        )
                        row = await cursor.fetchone()
                        if row:
                            data = dict(row)
                            for excl in EXCLUDED_COLUMNS:
                                data.pop(excl, None)
                            # Enforce authenticated ownership on remote write.
                            data["user_id"] = user_id
                            sb.table(table).upsert(
                                data, on_conflict="id"
                            ).execute()
                    else:
                        # Hard-delete in Supabase for non-soft-delete tables
                        sb.table(table).delete().eq(
                            "id", record_id
                        ).eq(
                            "user_id", user_id
                        ).execute()

                elif operation in ("INSERT", "UPDATE"):
                    cursor = await db.db.execute(
                        f"SELECT * FROM {table} WHERE id = ? AND user_id = ?",
                        (record_id, user_id),
                    )
                    row = await cursor.fetchone()
                    if row:
                        data = dict(row)
                        for excl in EXCLUDED_COLUMNS:
                            data.pop(excl, None)
                        # Parse JSON columns back for Supabase
                        for col in ("attached_files", "variables", "metadata", "quick_actions",
                                    "input", "output", "tags", "events", "extra_settings"):
                            if col in data and isinstance(data[col], str):
                                try:
                                    data[col] = json.loads(data[col])
                                except (json.JSONDecodeError, TypeError):
                                    pass
                        # Convert SQLite integers to bools for boolean columns
                        for col in (
                            "pinned", "archived", "is_default", "supports_streaming",
                            "supports_images", "is_active", "success", "auto_scroll",
                            "autostart", "always_on_top", "app_icon_visible", "is_built_in",
                        ):
                            if col in data and isinstance(data[col], int):
                                data[col] = bool(data[col])

                        # Convert empty strings to None for UUID/nullable columns
                        # (Postgres rejects '' for uuid type)
                        for col in (
                            "user_id", "conversation_id", "session_id",
                            "selected_system_prompt_id", "system_prompt_id",
                            "cost_log_id", "trace_id", "parent_span_id",
                        ):
                            if col in data and data[col] == "":
                                data[col] = None

                        # Enforce authenticated ownership on remote write.
                        data["user_id"] = user_id

                        sb.table(table).upsert(
                            data, on_conflict="id"
                        ).execute()

                        # Mark as synced locally
                        await db.db.execute(
                            f"UPDATE {table} SET sync_status = 'synced' WHERE id = ? AND user_id = ?",
                            (record_id, user_id),
                        )

                # Remove from sync queue on success
                await db.remove_sync_item(item["id"], commit=False)
                pushed += 1

            except Exception as e:
                error_msg = f"Push {operation} {table}/{record_id}: {e}"
                logger.warning(error_msg)
                errors.append(error_msg)
                await db.increment_sync_retry(item["id"], str(e), commit=False)

        # Single commit for all push changes (queue removals + sync_status updates)
        if items:
            await db.db.commit()

        return {"pushed": pushed, "errors": errors}

    # ══════════════════════════════════════════════════════════════════════
    # PULL — Supabase → local
    # ══════════════════════════════════════════════════════════════════════

    async def pull(self, client: Optional[Client] = None) -> dict:
        """
        Fetch records from Supabase updated since last sync.
        Upsert into SQLite with conflict resolution (last-write-wins).
        Returns: {"pulled": int, "conflicts": int, "errors": list[str]}
        """
        from services.database_service import get_db

        sb = client or self._supabase
        if not sb:
            return {"pulled": 0, "conflicts": 0, "errors": ["Supabase not configured"]}

        db = get_db()
        pulled = 0
        conflicts = 0
        errors = []
        since = self._last_sync_at or "2020-01-01T00:00:00+00:00"
        user_id = self._user_id

        for table in SYNCABLE_TABLES:
            try:
                # Fetch remote records updated since last sync, scoped to current user
                query = sb.table(table).select("*")

                # Scope to current user (multi-tenant isolation)
                if user_id:
                    query = query.eq("user_id", user_id)

                # Use created_at for tables that don't have updated_at
                if table in ("cost_logs", "messages", "traces", "spans", "feedback"):
                    query = query.gte("created_at", since)
                else:
                    query = query.gte("updated_at", since)

                result = query.execute()

                for remote_row in result.data:
                    record_id = remote_row.get("id")
                    if not record_id:
                        continue

                    # Check local record
                    cursor = await db.db.execute(
                        f"SELECT * FROM {table} WHERE id = ?", (record_id,)
                    )
                    local_row = await cursor.fetchone()

                    if local_row:
                        local_dict = dict(local_row)
                        # Conflict resolution: last-write-wins
                        conflict_resolved = self._resolve_conflict(
                            table, local_dict, remote_row
                        )
                        if conflict_resolved == "remote":
                            await self._upsert_local(db, table, remote_row)
                            pulled += 1
                            conflicts += 1
                        elif conflict_resolved == "skip":
                            # Local is newer, skip
                            pass
                    else:
                        # New remote record — insert locally
                        await self._upsert_local(db, table, remote_row)
                        pulled += 1

            except Exception as e:
                if _is_table_not_found(e):
                    if table not in _warned_missing_tables:
                        logger.info("Pull: remote table '%s' does not exist in Supabase — skipping (migration pending)", table)
                        _warned_missing_tables.add(table)
                else:
                    error_msg = f"Pull {table}: {e}"
                    logger.warning(error_msg)
                    errors.append(error_msg)

        if pulled:
            await db.db.commit()

        return {"pulled": pulled, "conflicts": conflicts, "errors": errors}

    def _resolve_conflict(self, table: str, local: dict, remote: dict) -> str:
        """
        Compare timestamps and decide: 'remote' (use remote), 'skip' (keep local).
        Uses last-write-wins strategy.
        """
        # Determine timestamp field
        if table in ("cost_logs", "messages"):
            ts_field = "created_at"
        else:
            ts_field = "updated_at"

        local_ts = local.get(ts_field, "")
        remote_ts = remote.get(ts_field, "")

        if not local_ts or not remote_ts:
            return "remote"  # If we can't compare, prefer remote

        # If local was modified but not yet synced (pending), check timestamps
        if local.get("sync_status") == "pending":
            # Local has unsaved changes — only take remote if it's strictly newer
            if remote_ts > local_ts:
                return "remote"
            return "skip"

        # Local is synced or local_only — take remote if equal or newer
        if remote_ts >= local_ts:
            return "remote"
        return "skip"

    async def _upsert_local(self, db, table: str, remote_row: dict):
        """Upsert a remote record into local SQLite.

        Uses INSERT … ON CONFLICT(id) DO UPDATE instead of INSERT OR REPLACE
        so that existing rows are updated in-place.  INSERT OR REPLACE performs
        a DELETE+INSERT which triggers FK constraint checks (and, with CASCADE,
        would delete child rows like messages when a conversation is replaced).
        """
        # Get column names from the row
        columns = list(remote_row.keys())
        # Add sync_status as 'synced'
        if "sync_status" not in columns:
            columns.append("sync_status")
            remote_row["sync_status"] = "synced"
        else:
            remote_row["sync_status"] = "synced"

        # Serialize JSON/JSONB columns for SQLite text storage.
        for col in (
            "attached_files",
            "variables",
            "metadata",
            "quick_actions",
            "input",
            "output",
            "tags",
            "events",
            "extra_settings",
        ):
            if col in remote_row and isinstance(remote_row[col], (dict, list)):
                remote_row[col] = json.dumps(remote_row[col])

        # Convert booleans to integers for SQLite
        for col in (
            "pinned", "archived", "is_default", "supports_streaming",
            "supports_images", "is_active", "success", "auto_scroll",
            "autostart", "always_on_top", "app_icon_visible", "is_built_in",
        ):
            if col in remote_row and isinstance(remote_row[col], bool):
                remote_row[col] = 1 if remote_row[col] else 0

        placeholders = ", ".join(["?"] * len(columns))
        col_names = ", ".join(columns)
        values = [remote_row.get(c) for c in columns]

        # Build ON CONFLICT … DO UPDATE SET for all non-PK columns
        update_cols = [c for c in columns if c != "id"]
        update_clause = ", ".join(f"{c} = excluded.{c}" for c in update_cols)

        await db.db.execute(
            f"INSERT INTO {table} ({col_names}) VALUES ({placeholders}) "
            f"ON CONFLICT(id) DO UPDATE SET {update_clause}",
            values,
        )

    # ══════════════════════════════════════════════════════════════════════
    # PULL DELETES — reconcile local synced records against Supabase
    # ══════════════════════════════════════════════════════════════════════

    async def pull_deletes(self, client: Optional[Client] = None) -> dict:
        """
        Reconcile: find local 'synced' records that no longer exist in
        Supabase and delete them locally.  This catches hard-deletes made
        directly in the Supabase dashboard or by other clients.

        Child tables (messages) are processed before parent tables
        (conversations) to respect foreign-key constraints.

        Returns: {"deleted": int, "errors": list[str]}
        """
        from services.database_service import get_db

        sb = client or self._supabase
        if not sb:
            return {"deleted": 0, "errors": ["Supabase not configured"]}

        user_id = self._user_id
        if not user_id:
            return {"deleted": 0, "errors": ["No user_id — skipping reconcile"]}

        db = get_db()
        deleted = 0
        errors = []

        # Process child tables before parent tables (FK safety).
        delete_order = [
            "feedback",           # FK → traces (child first)
            "spans",              # FK → traces (child first)
            "messages",           # FK → conversations
            "cost_logs",
            "traces",
            "conversations",
            "system_prompts",
            "provider_configs",
            "user_settings",
            "api_key_pool",
            "modes",
        ]

        for table in delete_order:
            if table not in SYNCABLE_TABLES:
                continue
            try:
                # Fetch all IDs from Supabase for this user (high limit to
                # avoid PostgREST default pagination cutting results short).
                query = sb.table(table).select("id").eq("user_id", user_id)
                result = query.limit(100000).execute()
                remote_ids: set[str] = {row["id"] for row in result.data}

                # Local synced records for this user
                cursor = await db.db.execute(
                    f"SELECT id FROM {table} WHERE sync_status = 'synced' AND user_id = ?",
                    (user_id,),
                )
                local_rows = await cursor.fetchall()
                local_synced_ids: set[str] = {row["id"] for row in local_rows}

                # Orphans: exist locally (synced) but NOT in Supabase
                orphan_ids = local_synced_ids - remote_ids
                if not orphan_ids:
                    continue

                for orphan_id in orphan_ids:
                    # Cascade: when removing a conversation, also remove its
                    # messages so the FK constraint isn't violated.
                    if table == "conversations":
                        await db.db.execute(
                            "DELETE FROM messages WHERE conversation_id = ?",
                            (orphan_id,),
                        )

                    await db.db.execute(
                        f"DELETE FROM {table} WHERE id = ?", (orphan_id,)
                    )
                    deleted += 1

                if orphan_ids:
                    logger.info(
                        "Reconcile-deleted %d orphan(s) from %s",
                        len(orphan_ids), table,
                    )

            except Exception as e:
                if _is_table_not_found(e):
                    if table not in _warned_missing_tables:
                        logger.info("Reconcile: remote table '%s' does not exist in Supabase — skipping (migration pending)", table)
                        _warned_missing_tables.add(table)
                else:
                    error_msg = f"Reconcile {table}: {e}"
                    logger.warning(error_msg)
                    errors.append(error_msg)

        if deleted:
            await db.db.commit()

        return {"deleted": deleted, "errors": errors}

    # ══════════════════════════════════════════════════════════════════════
    # SYNC CYCLE — push + pull
    # ══════════════════════════════════════════════════════════════════════

    async def sync_cycle(self, user_id: Optional[str] = None, access_token: Optional[str] = None) -> dict:
        """Run a full sync cycle: push then pull.
        
        Uses the pre-configured client for transport. Push/pull operations are
        always explicitly scoped to the authenticated user_id.
        """
        # Store user context for background polling
        if user_id:
            self._user_id = user_id
        if access_token:
            self._access_token = access_token

        # Use the configured client configured at startup / start endpoint.
        client = self._supabase
        if client and self._access_token:
            try:
                client.postgrest.auth(self._access_token)
            except Exception as exc:
                logger.warning("Failed to attach Supabase user token for sync: %s", exc)

        start = time.monotonic()

        push_result = await self.push(client=client)
        pull_result = await self.pull(client=client)
        reconcile_result = await self.pull_deletes(client=client)

        duration_ms = int((time.monotonic() - start) * 1000)
        self._last_sync_at = _now_iso()

        result = {
            "pushed": push_result["pushed"],
            "pulled": pull_result["pulled"],
            "conflicts": pull_result["conflicts"],
            "reconciled_deletes": reconcile_result["deleted"],
            "errors": push_result["errors"] + pull_result["errors"] + reconcile_result["errors"],
            "duration_ms": duration_ms,
        }

        total = result["pushed"] + result["pulled"] + result["reconciled_deletes"]
        if total > 0 or result["errors"]:
            logger.info(
                f"Sync cycle: pushed={result['pushed']}, pulled={result['pulled']}, "
                f"conflicts={result['conflicts']}, reconciled_deletes={result['reconciled_deletes']}, "
                f"errors={len(result['errors'])}, "
                f"duration={duration_ms}ms"
            )

        return result

    # ══════════════════════════════════════════════════════════════════════
    # BACKGROUND TASK — polling loop
    # ══════════════════════════════════════════════════════════════════════

    async def start(self):
        """Start the background sync polling task."""
        if self._running:
            logger.warning("SyncService already running")
            return
        if not self._supabase:
            logger.info("SyncService not started — Supabase not configured")
            return

        self._running = True
        self._task = asyncio.create_task(self._polling_loop())
        logger.info(f"SyncService background task started (interval={self._interval_sec}s)")

    async def stop(self):
        """Stop the background sync polling task."""
        self._running = False
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None
        logger.info("SyncService background task stopped")

    async def _polling_loop(self):
        """Background loop that runs sync_cycle on interval."""
        while self._running:
            try:
                await self.sync_cycle(
                    user_id=self._user_id,
                    access_token=self._access_token,
                )
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Sync polling error: {e}")

            try:
                await asyncio.sleep(self._interval_sec)
            except asyncio.CancelledError:
                break


# ── Singleton ───────────────────────────────────────────────────────────

_sync_service: Optional[SyncService] = None


def get_sync_service() -> SyncService:
    """Get or create the global SyncService instance."""
    global _sync_service
    if _sync_service is None:
        _sync_service = SyncService()
    return _sync_service
