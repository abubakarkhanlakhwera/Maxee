"""
DatabaseService — SQLite-first local storage for IMAx.

Provides async CRUD operations for all entities using aiosqlite.
All tables created on first run with CREATE TABLE IF NOT EXISTS.
WAL mode enabled for concurrent read access.
"""

import aiosqlite
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Optional
from services.encryption import encrypt_api_key, decrypt_api_key

logger = logging.getLogger(__name__)

# ── Schema DDL ──────────────────────────────────────────────────────────

SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT 'Untitled',
    provider_key TEXT,
    model TEXT,
    system_prompt_id TEXT,
    mode TEXT DEFAULT 'general',
    message_count INTEGER NOT NULL DEFAULT 0,
    total_input_tokens INTEGER NOT NULL DEFAULT 0,
    total_output_tokens INTEGER NOT NULL DEFAULT 0,
    total_cost_usd REAL NOT NULL DEFAULT 0.0,
    pinned INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    conversation_id TEXT NOT NULL REFERENCES conversations(id),
    role TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    attached_files TEXT DEFAULT '[]',
    input_tokens INTEGER,
    output_tokens INTEGER,
    cost_usd REAL,
    model_used TEXT,
    provider_key TEXT,
    latency_ms INTEGER,
    finish_reason TEXT,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_prompts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    prompt TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    usage_count INTEGER NOT NULL DEFAULT 0,
    mode TEXT DEFAULT 'general',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_configs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    provider_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    provider_type TEXT NOT NULL DEFAULT 'builtin',
    curl_template TEXT,
    api_key_encrypted TEXT,
    model TEXT,
    base_url TEXT,
    response_content_path TEXT NOT NULL DEFAULT 'choices[0].message.content',
    supports_streaming INTEGER NOT NULL DEFAULT 1,
    supports_images INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    variables TEXT DEFAULT '{}',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cost_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    session_id TEXT,
    conversation_id TEXT,
    request_type TEXT NOT NULL DEFAULT 'ai_completion',
    model TEXT NOT NULL,
    session_mode TEXT,
    provider_key TEXT,
    input_tokens INTEGER,
    output_tokens INTEGER,
    audio_duration_sec REAL,
    word_count INTEGER,
    cost_usd REAL NOT NULL DEFAULT 0.0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    success INTEGER NOT NULL DEFAULT 1,
    error_message TEXT,
    metadata TEXT DEFAULT '{}',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_key_pool (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    provider_key TEXT NOT NULL,
    api_key_encrypted TEXT NOT NULL,
    label TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_used_at TEXT,
    total_requests INTEGER NOT NULL DEFAULT 0,
    total_cost_usd REAL NOT NULL DEFAULT 0.0,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL DEFAULT 'dark',
    preferred_model TEXT DEFAULT 'gpt-4o',
    language TEXT DEFAULT 'English',
    response_length TEXT DEFAULT 'auto',
    auto_scroll INTEGER NOT NULL DEFAULT 1,
    overlay_opacity REAL DEFAULT 0.95,
    overlay_width INTEGER DEFAULT 600,
    autostart INTEGER NOT NULL DEFAULT 0,
    always_on_top INTEGER NOT NULL DEFAULT 1,
    app_icon_visible INTEGER NOT NULL DEFAULT 1,
    backend_url TEXT,
    selected_provider_key TEXT,
    selected_model TEXT,
    selected_system_prompt_id TEXT,
    supabase_url TEXT,
    supabase_anon_key TEXT,
    supabase_sync_interval_sec INTEGER NOT NULL DEFAULT 30,
    extra_settings TEXT DEFAULT '{}',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS traces (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    conversation_id TEXT,
    session_id TEXT,
    name TEXT NOT NULL DEFAULT 'chat_completion',
    run_type TEXT NOT NULL DEFAULT 'chain',
    status TEXT NOT NULL DEFAULT 'pending',
    input TEXT DEFAULT '{}',
    output TEXT DEFAULT '{}',
    error TEXT,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    provider_key TEXT,
    model TEXT,
    tags TEXT DEFAULT '[]',
    metadata TEXT DEFAULT '{}',
    feedback_score REAL,
    feedback_comment TEXT,
    parent_trace_id TEXT,
    cost_log_id TEXT,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    start_time TEXT NOT NULL,
    end_time TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spans (
    id TEXT PRIMARY KEY,
    trace_id TEXT NOT NULL REFERENCES traces(id),
    parent_span_id TEXT,
    user_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    span_type TEXT NOT NULL DEFAULT 'llm',
    status TEXT NOT NULL DEFAULT 'pending',
    input TEXT DEFAULT '{}',
    output TEXT DEFAULT '{}',
    error TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd REAL NOT NULL DEFAULT 0.0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    provider_key TEXT,
    model TEXT,
    metadata TEXT DEFAULT '{}',
    events TEXT DEFAULT '[]',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    start_time TEXT NOT NULL,
    end_time TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    trace_id TEXT REFERENCES traces(id),
    span_id TEXT REFERENCES spans(id),
    message_id TEXT,
    conversation_id TEXT,
    score REAL,
    value TEXT,
    comment TEXT,
    correction TEXT,
    feedback_source TEXT NOT NULL DEFAULT 'user',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_queue (
    id TEXT PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT '',
    payload TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 5,
    error_message TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    avatar_url TEXT DEFAULT '',
    avatar_base64 TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    company TEXT DEFAULT '',
    job_title TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    location TEXT DEFAULT '',
    website TEXT DEFAULT '',
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_sync_status ON conversations(sync_status);
CREATE INDEX IF NOT EXISTS idx_conversations_deleted_at ON conversations(deleted_at);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_sync_status ON messages(sync_status);

CREATE INDEX IF NOT EXISTS idx_cost_logs_conversation_id ON cost_logs(conversation_id);
CREATE INDEX IF NOT EXISTS idx_cost_logs_user_id ON cost_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_cost_logs_created_at ON cost_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_cost_logs_provider_key ON cost_logs(provider_key);
CREATE INDEX IF NOT EXISTS idx_cost_logs_sync_status ON cost_logs(sync_status);

CREATE INDEX IF NOT EXISTS idx_system_prompts_user_id ON system_prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_provider_configs_user_id ON provider_configs(user_id);
CREATE INDEX IF NOT EXISTS idx_api_key_pool_user_id ON api_key_pool(user_id);
CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);

CREATE INDEX IF NOT EXISTS idx_sync_queue_retry ON sync_queue(retry_count, created_at);

CREATE INDEX IF NOT EXISTS idx_traces_user_id ON traces(user_id);
CREATE INDEX IF NOT EXISTS idx_traces_conversation_id ON traces(conversation_id);
CREATE INDEX IF NOT EXISTS idx_traces_status ON traces(status);
CREATE INDEX IF NOT EXISTS idx_traces_created_at ON traces(created_at);
CREATE INDEX IF NOT EXISTS idx_traces_sync_status ON traces(sync_status);
CREATE INDEX IF NOT EXISTS idx_traces_start_time ON traces(start_time);

CREATE INDEX IF NOT EXISTS idx_spans_trace_id ON spans(trace_id);
CREATE INDEX IF NOT EXISTS idx_spans_user_id ON spans(user_id);
CREATE INDEX IF NOT EXISTS idx_spans_sync_status ON spans(sync_status);
CREATE INDEX IF NOT EXISTS idx_spans_span_type ON spans(span_type);

CREATE INDEX IF NOT EXISTS idx_feedback_trace_id ON feedback(trace_id);
CREATE INDEX IF NOT EXISTS idx_feedback_user_id ON feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_sync_status ON feedback(sync_status);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);

-- Modes table for contextual mode system (Interview, Sales, Student, General, custom)
CREATE TABLE IF NOT EXISTS modes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt_id TEXT,
    quick_actions TEXT NOT NULL DEFAULT '[]',
    is_built_in INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (system_prompt_id) REFERENCES system_prompts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_modes_user_id ON modes(user_id);
CREATE INDEX IF NOT EXISTS idx_modes_user_active ON modes(user_id, is_active);
"""


def _now() -> str:
    """Return current UTC timestamp as ISO string."""
    return datetime.now(timezone.utc).isoformat()


def _uuid() -> str:
    """Generate a new UUID v4 string."""
    return str(uuid.uuid4())


def _row_to_dict(row: aiosqlite.Row) -> dict:
    """Convert an aiosqlite Row to a plain dict."""
    return dict(row)


class DatabaseService:
    """
    Async SQLite database service for IMAx.

    Usage:
        db = DatabaseService("imax.db")
        await db.init()
        # ... use CRUD methods ...
        await db.close()
    """

    def __init__(self, sqlite_path: str):
        self.sqlite_path = sqlite_path
        self._db: Optional[aiosqlite.Connection] = None
        self._sync_enabled: bool = False  # Set by SyncService when Supabase is configured

    async def init(self):
        """Open connection, enable WAL, create tables."""
        logger.info(f"Initializing SQLite database at: {self.sqlite_path}")
        self._db = await aiosqlite.connect(self.sqlite_path)
        self._db.row_factory = aiosqlite.Row

        # Execute schema (split by statement since executescript doesn't support PRAGMA well)
        for statement in SCHEMA_SQL.strip().split(";"):
            stmt = statement.strip()
            if stmt:
                await self._db.execute(stmt)
        await self._db.commit()

        # ── Migrations for existing databases ──────────────────────────
        await self._run_migrations()

        logger.info("SQLite database initialized successfully.")

    async def _run_migrations(self):
        """Apply schema migrations for columns added after initial release."""
        # Migration: add user_id to sync_queue (multi-tenant scoping)
        try:
            cursor = await self._db.execute("PRAGMA table_info(sync_queue)")
            cols = {row[1] for row in await cursor.fetchall()}
            if "user_id" not in cols:
                await self._db.execute(
                    "ALTER TABLE sync_queue ADD COLUMN user_id TEXT NOT NULL DEFAULT ''"
                )
                await self._db.commit()
                logger.info("Migration: added user_id column to sync_queue")
        except Exception as e:
            logger.debug("sync_queue migration check: %s", e)

        # Index created here (not in SCHEMA_SQL) so it works for both
        # fresh databases and existing ones that just got the column.
        try:
            await self._db.execute(
                "CREATE INDEX IF NOT EXISTS idx_sync_queue_user_id "
                "ON sync_queue(user_id, retry_count, created_at)"
            )
            await self._db.commit()
        except Exception as e:
            logger.debug("sync_queue index check: %s", e)

        # Migration: add cost_log_id to traces (replaces total_tokens/total_cost_usd)
        try:
            cursor = await self._db.execute("PRAGMA table_info(traces)")
            cols = {row[1] for row in await cursor.fetchall()}
            if "cost_log_id" not in cols:
                await self._db.execute(
                    "ALTER TABLE traces ADD COLUMN cost_log_id TEXT"
                )
                await self._db.commit()
                logger.info("Migration: added cost_log_id column to traces")
        except Exception as e:
            logger.debug("traces cost_log_id migration check: %s", e)

        # Migration: add extra_settings JSON column to user_settings
        try:
            cursor = await self._db.execute("PRAGMA table_info(user_settings)")
            cols = {row[1] for row in await cursor.fetchall()}
            if "extra_settings" not in cols:
                await self._db.execute(
                    "ALTER TABLE user_settings ADD COLUMN extra_settings TEXT DEFAULT '{}'"
                )
                await self._db.commit()
                logger.info("Migration: added extra_settings column to user_settings")
        except Exception as e:
            logger.debug("user_settings extra_settings migration check: %s", e)

    async def close(self):
        """Close the database connection."""
        if self._db:
            await self._db.close()
            self._db = None
            logger.info("SQLite database connection closed.")

    @property
    def db(self) -> aiosqlite.Connection:
        if self._db is None:
            raise RuntimeError("DatabaseService not initialized. Call init() first.")
        return self._db

    def get_db_size(self) -> int:
        """Return the database file size in bytes."""
        try:
            return os.path.getsize(self.sqlite_path)
        except OSError:
            logger.debug("Could not stat DB file at %s", self.sqlite_path)
            return 0

    async def _maybe_enqueue(self, table_name: str, record_id: str, operation: str, payload: Optional[dict] = None):
        """Conditionally enqueue a sync item if sync is enabled.
        Looks up user_id from the source record for multi-tenant scoping."""
        if self._sync_enabled:
            # Resolve user_id from the record being synced
            user_id = ""
            try:
                cursor = await self.db.execute(
                    f"SELECT user_id FROM {table_name} WHERE id = ?", (record_id,)
                )
                row = await cursor.fetchone()
                if row:
                    user_id = row["user_id"] or ""
            except Exception:
                pass  # table may not have user_id (shouldn't happen for syncable tables)
            await self.enqueue_sync(table_name, record_id, operation, payload, user_id=user_id)

    # ══════════════════════════════════════════════════════════════════════
    # CONVERSATIONS
    # ══════════════════════════════════════════════════════════════════════

    async def create_conversation(self, data: dict) -> dict:
        """Create a new conversation. Returns the created record."""
        now = _now()
        conv_id = data.get("id", _uuid())
        await self.db.execute(
            """INSERT INTO conversations
               (id, user_id, title, provider_key, model, system_prompt_id,
                message_count, total_input_tokens, total_output_tokens, total_cost_usd,
                pinned, archived, deleted_at, sync_status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                conv_id,
                data.get("user_id", ""),
                data.get("title", "Untitled"),
                data.get("provider_key"),
                data.get("model"),
                data.get("system_prompt_id"),
                data.get("message_count", 0),
                data.get("total_input_tokens", 0),
                data.get("total_output_tokens", 0),
                data.get("total_cost_usd", 0.0),
                1 if data.get("pinned") else 0,
                1 if data.get("archived") else 0,
                data.get("deleted_at"),
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
                data.get("updated_at", now),
            ),
        )
        await self.db.commit()
        result = await self.get_conversation(conv_id)
        await self._maybe_enqueue("conversations", conv_id, "INSERT")
        return result

    async def get_conversation(self, conv_id: str, user_id: Optional[str] = None) -> Optional[dict]:
        """Get a single conversation by ID (excludes soft-deleted)."""
        query = "SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL"
        params: list = [conv_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def list_conversations(
        self,
        user_id: Optional[str] = None,
        pinned: Optional[bool] = None,
        archived: Optional[bool] = None,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[dict]:
        """List active conversations with optional filters."""
        query = "SELECT * FROM conversations WHERE deleted_at IS NULL"
        params: list = []

        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        if pinned is not None:
            query += " AND pinned = ?"
            params.append(1 if pinned else 0)
        if archived is not None:
            query += " AND archived = ?"
            params.append(1 if archived else 0)
        if search:
            query += " AND title LIKE ?"
            params.append(f"%{search}%")

        query += " ORDER BY updated_at DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def update_conversation(self, conv_id: str, data: dict, user_id: Optional[str] = None) -> Optional[dict]:
        """Update a conversation's mutable fields."""
        sets = []
        params = []
        allowed = {"title", "pinned", "archived", "provider_key", "model", "system_prompt_id", "sync_status"}
        for key, value in data.items():
            if key in allowed:
                if key in ("pinned", "archived"):
                    value = 1 if value else 0
                sets.append(f"{key} = ?")
                params.append(value)
        if not sets:
            return await self.get_conversation(conv_id)

        sets.append("updated_at = ?")
        params.append(_now())
        # Mark as pending if previously synced
        sets.append("sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END")

        query = f"UPDATE conversations SET {', '.join(sets)} WHERE id = ? AND deleted_at IS NULL"
        params.append(conv_id)
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        await self.db.execute(query, params)
        await self.db.commit()
        await self._maybe_enqueue("conversations", conv_id, "UPDATE")
        return await self.get_conversation(conv_id)

    async def soft_delete_conversation(self, conv_id: str, user_id: Optional[str] = None) -> Optional[dict]:
        """Soft-delete a conversation by setting deleted_at."""
        now = _now()
        query = """UPDATE conversations
               SET deleted_at = ?, updated_at = ?,
                   sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END
               WHERE id = ? AND deleted_at IS NULL"""
        params: list = [now, now, conv_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        await self.db.execute(query, params)
        # Also soft-delete messages
        msg_query = """UPDATE messages
               SET deleted_at = ?,
                   sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END
               WHERE conversation_id = ? AND deleted_at IS NULL"""
        msg_params: list = [now, conv_id]
        if user_id:
            msg_query += " AND user_id = ?"
            msg_params.append(user_id)
        await self.db.execute(msg_query, msg_params)
        await self.db.commit()
        await self._maybe_enqueue("conversations", conv_id, "DELETE")
        # Return with deleted_at set (bypass the deleted_at IS NULL filter)
        cursor = await self.db.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def _update_conversation_aggregates(self, conversation_id: str):
        """Recalculate conversation aggregates from messages (count user messages only)."""
        cursor = await self.db.execute(
            """SELECT
                 COUNT(CASE WHEN role = 'user' THEN 1 END) as message_count,
                 COALESCE(SUM(input_tokens), 0) as total_input_tokens,
                 COALESCE(SUM(output_tokens), 0) as total_output_tokens,
                 COALESCE(SUM(cost_usd), 0.0) as total_cost_usd
               FROM messages
               WHERE conversation_id = ? AND deleted_at IS NULL""",
            (conversation_id,),
        )
        row = await cursor.fetchone()
        if row:
            r = _row_to_dict(row)
            await self.db.execute(
                """UPDATE conversations
                   SET message_count = ?, total_input_tokens = ?,
                       total_output_tokens = ?, total_cost_usd = ?,
                       updated_at = ?
                   WHERE id = ?""",
                (
                    r["message_count"],
                    r["total_input_tokens"],
                    r["total_output_tokens"],
                    r["total_cost_usd"],
                    _now(),
                    conversation_id,
                ),
            )

    # ══════════════════════════════════════════════════════════════════════
    # MESSAGES
    # ══════════════════════════════════════════════════════════════════════

    async def create_message(self, data: dict) -> dict:
        """Create a message and update conversation aggregates."""
        now = _now()
        msg_id = data.get("id", _uuid())
        attached = data.get("attached_files", [])
        if isinstance(attached, list):
            attached = json.dumps(attached)

        await self.db.execute(
            """INSERT INTO messages
               (id, user_id, conversation_id, role, content, attached_files,
                input_tokens, output_tokens, cost_usd, model_used, provider_key,
                latency_ms, finish_reason, deleted_at, sync_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                msg_id,
                data.get("user_id", ""),
                data["conversation_id"],
                data["role"],
                data.get("content", ""),
                attached,
                data.get("input_tokens"),
                data.get("output_tokens"),
                data.get("cost_usd"),
                data.get("model_used"),
                data.get("provider_key"),
                data.get("latency_ms"),
                data.get("finish_reason"),
                data.get("deleted_at"),
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
            ),
        )
        await self._update_conversation_aggregates(data["conversation_id"])
        await self.db.commit()
        await self._maybe_enqueue("messages", msg_id, "INSERT")

        cursor = await self.db.execute("SELECT * FROM messages WHERE id = ?", (msg_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else {"id": msg_id}

    async def list_messages(self, conversation_id: str, user_id: Optional[str] = None) -> list[dict]:
        """List all active messages for a conversation, ordered by created_at."""
        query = """SELECT * FROM messages
               WHERE conversation_id = ? AND deleted_at IS NULL"""
        params: list = [conversation_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        query += " ORDER BY created_at ASC"
        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            # Parse attached_files JSON
            try:
                d["attached_files"] = json.loads(d.get("attached_files", "[]") or "[]")
            except (json.JSONDecodeError, TypeError):
                d["attached_files"] = []
            result.append(d)
        return result

    # ══════════════════════════════════════════════════════════════════════
    # SYSTEM PROMPTS
    # ══════════════════════════════════════════════════════════════════════

    async def create_system_prompt(self, data: dict) -> dict:
        now = _now()
        sp_id = data.get("id", _uuid())
        await self.db.execute(
            """INSERT INTO system_prompts
               (id, user_id, name, prompt, is_default, usage_count, sync_status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                sp_id,
                data.get("user_id", ""),
                data["name"],
                data["prompt"],
                1 if data.get("is_default") else 0,
                data.get("usage_count", 0),
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
                data.get("updated_at", now),
            ),
        )
        await self.db.commit()
        result = await self.get_system_prompt(sp_id)
        await self._maybe_enqueue("system_prompts", sp_id, "INSERT")
        return result

    async def get_system_prompt(self, sp_id: str, user_id: Optional[str] = None) -> Optional[dict]:
        query = "SELECT * FROM system_prompts WHERE id = ?"
        params: list = [sp_id]
        if user_id:
            query += " AND (user_id = ? OR user_id = '' OR user_id IS NULL)"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def list_system_prompts(self, user_id: Optional[str] = None) -> list[dict]:
        if user_id:
            cursor = await self.db.execute(
                "SELECT * FROM system_prompts WHERE (user_id = ? OR user_id = '' OR user_id IS NULL) ORDER BY is_default DESC, created_at ASC",
                (user_id,),
            )
        else:
            cursor = await self.db.execute(
                "SELECT * FROM system_prompts ORDER BY is_default DESC, created_at ASC"
            )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def update_system_prompt(self, sp_id: str, data: dict, user_id: Optional[str] = None) -> Optional[dict]:
        sets = []
        params = []
        allowed = {"name", "prompt", "is_default", "usage_count", "sync_status"}
        for key, value in data.items():
            if key in allowed:
                if key == "is_default":
                    value = 1 if value else 0
                sets.append(f"{key} = ?")
                params.append(value)
        if not sets:
            return await self.get_system_prompt(sp_id)

        sets.append("updated_at = ?")
        params.append(_now())
        sets.append("sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END")

        query = f"UPDATE system_prompts SET {', '.join(sets)} WHERE id = ?"
        params.append(sp_id)
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        await self.db.execute(query, params)
        await self.db.commit()
        await self._maybe_enqueue("system_prompts", sp_id, "UPDATE")
        return await self.get_system_prompt(sp_id)

    async def delete_system_prompt(self, sp_id: str, user_id: Optional[str] = None) -> bool:
        query = "DELETE FROM system_prompts WHERE id = ?"
        params: list = [sp_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        await self.db.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            await self._maybe_enqueue("system_prompts", sp_id, "DELETE")
        return deleted

    async def increment_system_prompt_usage(self, sp_id: str):
        await self.db.execute(
            "UPDATE system_prompts SET usage_count = usage_count + 1, updated_at = ? WHERE id = ?",
            (_now(), sp_id),
        )
        await self.db.commit()

    # ══════════════════════════════════════════════════════════════════════
    # PROVIDER CONFIGS
    # ══════════════════════════════════════════════════════════════════════

    async def create_provider_config(self, data: dict) -> dict:
        now = _now()
        pc_id = data.get("id", _uuid())
        variables = data.get("variables", {})
        if isinstance(variables, dict):
            variables = json.dumps(variables)

        # Encrypt API key if provided in plain text
        api_key = data.get("api_key_encrypted") or data.get("api_key")
        if api_key and not api_key.startswith("gAAAAA"):
            try:
                api_key = encrypt_api_key(api_key)
            except Exception as e:
                logger.warning("Failed to encrypt API key: %s", e)

        await self.db.execute(
            """INSERT INTO provider_configs
               (id, user_id, provider_key, display_name, provider_type, curl_template,
                api_key_encrypted, model, base_url, response_content_path,
                supports_streaming, supports_images, is_active, variables,
                sync_status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                pc_id,
                data.get("user_id", ""),
                data["provider_key"],
                data["display_name"],
                data.get("provider_type", "builtin"),
                data.get("curl_template"),
                api_key,
                data.get("model"),
                data.get("base_url"),
                data.get("response_content_path", "choices[0].message.content"),
                1 if data.get("supports_streaming", True) else 0,
                1 if data.get("supports_images") else 0,
                1 if data.get("is_active", True) else 0,
                variables,
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
                data.get("updated_at", now),
            ),
        )
        await self.db.commit()
        result = await self.get_provider_config(pc_id)
        await self._maybe_enqueue("provider_configs", pc_id, "INSERT")
        return result

    async def get_provider_config(self, pc_id: str) -> Optional[dict]:
        cursor = await self.db.execute("SELECT * FROM provider_configs WHERE id = ?", (pc_id,))
        row = await cursor.fetchone()
        if row:
            d = _row_to_dict(row)
            try:
                d["variables"] = json.loads(d.get("variables", "{}") or "{}")
            except (json.JSONDecodeError, TypeError):
                d["variables"] = {}
            # Decrypt API key for consumers
            if d.get("api_key_encrypted"):
                try:
                    d["api_key_decrypted"] = decrypt_api_key(d["api_key_encrypted"])
                except Exception:
                    logger.warning("Failed to decrypt API key for provider config %s", pc_id)
                    d["api_key_decrypted"] = None
            return d
        return None

    async def list_provider_configs(self, user_id: Optional[str] = None) -> list[dict]:
        if user_id:
            cursor = await self.db.execute(
                "SELECT * FROM provider_configs WHERE user_id = ? ORDER BY created_at ASC",
                (user_id,),
            )
        else:
            cursor = await self.db.execute(
                "SELECT * FROM provider_configs ORDER BY created_at ASC"
            )
        rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            try:
                d["variables"] = json.loads(d.get("variables", "{}") or "{}")
            except (json.JSONDecodeError, TypeError):
                d["variables"] = {}
            # Decrypt API key
            if d.get("api_key_encrypted"):
                try:
                    d["api_key_decrypted"] = decrypt_api_key(d["api_key_encrypted"])
                except Exception:
                    logger.warning("Failed to decrypt API key for config %s", d.get("id"))
                    d["api_key_decrypted"] = None
            result.append(d)
        return result

    async def update_provider_config(self, pc_id: str, data: dict, user_id: Optional[str] = None) -> Optional[dict]:
        sets = []
        params = []
        allowed = {
            "display_name", "curl_template", "api_key_encrypted", "model",
            "base_url", "response_content_path", "supports_streaming",
            "supports_images", "is_active", "variables", "sync_status",
        }
        for key, value in data.items():
            if key in allowed:
                if key in ("supports_streaming", "supports_images", "is_active"):
                    value = 1 if value else 0
                elif key == "variables" and isinstance(value, dict):
                    value = json.dumps(value)
                elif key == "api_key_encrypted" and value and not str(value).startswith("gAAAAA"):
                    value = encrypt_api_key(value)
                sets.append(f"{key} = ?")
                params.append(value)
        if not sets:
            return await self.get_provider_config(pc_id)

        sets.append("updated_at = ?")
        params.append(_now())
        sets.append("sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END")

        query = f"UPDATE provider_configs SET {', '.join(sets)} WHERE id = ?"
        params.append(pc_id)
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        await self.db.execute(query, params)
        await self.db.commit()
        await self._maybe_enqueue("provider_configs", pc_id, "UPDATE")
        return await self.get_provider_config(pc_id)

    async def delete_provider_config(self, pc_id: str, user_id: Optional[str] = None) -> bool:
        query = "DELETE FROM provider_configs WHERE id = ?"
        params: list = [pc_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        await self.db.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            await self._maybe_enqueue("provider_configs", pc_id, "DELETE")
        return deleted

    # ══════════════════════════════════════════════════════════════════════
    # USER SETTINGS
    # ══════════════════════════════════════════════════════════════════════

    async def get_or_create_settings(self, user_id: Optional[str] = None) -> dict:
        """Get the user settings row, creating a default one if none exists.
        
        If a user_id is given but no matching row exists, tries to claim an
        orphaned row (user_id IS NULL or '') before creating a fresh one.
        """
        if user_id:
            cursor = await self.db.execute(
                "SELECT * FROM user_settings WHERE user_id = ? LIMIT 1", (user_id,)
            )
            row = await cursor.fetchone()
            if row:
                return _row_to_dict(row)

            # Claim an orphaned row (created before auth was available)
            cursor = await self.db.execute(
                "SELECT * FROM user_settings WHERE user_id IS NULL OR user_id = '' LIMIT 1"
            )
            orphan = await cursor.fetchone()
            if orphan:
                orphan_id = orphan["id"] if isinstance(orphan, dict) else orphan[0]
                await self.db.execute(
                    "UPDATE user_settings SET user_id = ?, updated_at = ?, "
                    "sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END "
                    "WHERE id = ?",
                    (user_id, _now(), orphan_id),
                )
                await self.db.commit()
                await self._maybe_enqueue("user_settings", orphan_id, "UPDATE")
                logger.info("Claimed orphaned user_settings row %s for user %s", orphan_id, user_id)
                cursor = await self.db.execute(
                    "SELECT * FROM user_settings WHERE id = ?", (orphan_id,)
                )
                row = await cursor.fetchone()
                return _row_to_dict(row)
        else:
            cursor = await self.db.execute("SELECT * FROM user_settings LIMIT 1")
            row = await cursor.fetchone()
            if row:
                return _row_to_dict(row)

        # Create default
        now = _now()
        settings_id = _uuid()
        await self.db.execute(
            """INSERT INTO user_settings (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)""",
            (settings_id, user_id or '', now, now),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM user_settings WHERE id = ?", (settings_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("user_settings", settings_id, "INSERT")
        return _row_to_dict(row)

    async def update_settings(self, data: dict, user_id: Optional[str] = None) -> dict:
        """Update user settings. Creates default row first if needed."""
        current = await self.get_or_create_settings(user_id=user_id)
        sets = []
        params = []
        allowed = {
            "theme", "preferred_model", "language", "response_length",
            "auto_scroll", "overlay_opacity", "overlay_width", "autostart",
            "always_on_top", "app_icon_visible", "backend_url",
            "selected_provider_key", "selected_model", "selected_system_prompt_id",
            "supabase_url", "supabase_anon_key",
            "supabase_sync_interval_sec", "extra_settings", "user_id",
        }
        for key, value in data.items():
            if key in allowed:
                if key in ("auto_scroll", "autostart", "always_on_top", "app_icon_visible"):
                    value = 1 if value else 0
                if key == "extra_settings" and isinstance(value, dict):
                    value = json.dumps(value)
                sets.append(f"{key} = ?")
                params.append(value)
        if not sets:
            return current

        sets.append("updated_at = ?")
        params.append(_now())
        sets.append("sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END")

        params.append(current["id"])
        await self.db.execute(
            f"UPDATE user_settings SET {', '.join(sets)} WHERE id = ?", params
        )
        await self.db.commit()
        await self._maybe_enqueue("user_settings", current["id"], "UPDATE")
        return await self.get_or_create_settings(user_id=user_id)

    # ══════════════════════════════════════════════════════════════════════
    # API KEY POOL
    # ══════════════════════════════════════════════════════════════════════

    async def create_api_key(self, data: dict) -> dict:
        now = _now()
        key_id = data.get("id", _uuid())
        # Encrypt the API key before storing
        api_key_raw = data["api_key_encrypted"]
        if api_key_raw and not str(api_key_raw).startswith("gAAAAA"):
            api_key_raw = encrypt_api_key(api_key_raw)
        await self.db.execute(
            """INSERT INTO api_key_pool
               (id, user_id, provider_key, api_key_encrypted, label, is_active,
                last_used_at, total_requests, total_cost_usd, sync_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                key_id,
                data.get("user_id", ""),
                data["provider_key"],
                api_key_raw,
                data.get("label"),
                1 if data.get("is_active", True) else 0,
                data.get("last_used_at"),
                data.get("total_requests", 0),
                data.get("total_cost_usd", 0.0),
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
            ),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM api_key_pool WHERE id = ?", (key_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("api_key_pool", key_id, "INSERT")
        return _row_to_dict(row)

    async def list_api_keys(self, provider_key: Optional[str] = None, user_id: Optional[str] = None) -> list[dict]:
        query = "SELECT * FROM api_key_pool WHERE 1=1"
        params: list = []
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        if provider_key:
            query += " AND provider_key = ?"
            params.append(provider_key)
        query += " ORDER BY created_at ASC"
        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            if d.get("api_key_encrypted"):
                try:
                    d["api_key_decrypted"] = decrypt_api_key(d["api_key_encrypted"])
                except Exception:
                    logger.warning("Failed to decrypt API key for pool entry %s", d.get("id"))
                    d["api_key_decrypted"] = None
            result.append(d)
        return result

    async def update_api_key(self, key_id: str, data: dict, user_id: Optional[str] = None) -> Optional[dict]:
        sets = []
        params = []
        allowed = {"label", "is_active", "last_used_at", "total_requests", "total_cost_usd", "api_key_encrypted"}
        for key, value in data.items():
            if key in allowed:
                if key == "is_active":
                    value = 1 if value else 0
                elif key == "api_key_encrypted" and value and not str(value).startswith("gAAAAA"):
                    value = encrypt_api_key(value)
                sets.append(f"{key} = ?")
                params.append(value)
        user_clause = ""
        if user_id:
            user_clause = " AND user_id = ?"
        if not sets:
            query = f"SELECT * FROM api_key_pool WHERE id = ?{user_clause}"
            p = [key_id] + ([user_id] if user_id else [])
            cursor = await self.db.execute(query, p)
            row = await cursor.fetchone()
            return _row_to_dict(row) if row else None

        params.append(key_id)
        if user_id:
            params.append(user_id)
        await self.db.execute(
            f"UPDATE api_key_pool SET {', '.join(sets)} WHERE id = ?{user_clause}", params
        )
        await self.db.commit()
        cursor = await self.db.execute(f"SELECT * FROM api_key_pool WHERE id = ?{user_clause}",
                                       [key_id] + ([user_id] if user_id else []))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def delete_api_key(self, key_id: str, user_id: Optional[str] = None) -> bool:
        query = "DELETE FROM api_key_pool WHERE id = ?"
        params: list = [key_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        await self.db.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            await self._maybe_enqueue("api_key_pool", key_id, "DELETE")
        return deleted

    # ══════════════════════════════════════════════════════════════════════
    # COST LOGS
    # ══════════════════════════════════════════════════════════════════════

    async def create_cost_log(self, data: dict) -> dict:
        now = _now()
        log_id = data.get("id", _uuid())
        metadata = data.get("metadata", {})
        if isinstance(metadata, dict):
            metadata = json.dumps(metadata)

        await self.db.execute(
            """INSERT INTO cost_logs
               (id, user_id, session_id, conversation_id, request_type, model,
                session_mode, provider_key, input_tokens, output_tokens,
                audio_duration_sec, word_count, cost_usd, latency_ms,
                success, error_message, metadata, sync_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                log_id,
                data.get("user_id", ""),
                data.get("session_id"),
                data.get("conversation_id"),
                data.get("request_type", "ai_completion"),
                data["model"],
                data.get("session_mode"),
                data.get("provider_key"),
                data.get("input_tokens"),
                data.get("output_tokens"),
                data.get("audio_duration_sec"),
                data.get("word_count"),
                data.get("cost_usd", 0.0),
                data.get("latency_ms", 0),
                1 if data.get("success", True) else 0,
                data.get("error_message"),
                metadata,
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
            ),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM cost_logs WHERE id = ?", (log_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("cost_logs", log_id, "INSERT")
        return _row_to_dict(row) if row else {"id": log_id}

    async def list_cost_logs(
        self,
        user_id: Optional[str] = None,
        provider_key: Optional[str] = None,
        model: Optional[str] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        query = "SELECT * FROM cost_logs WHERE 1=1"
        params: list = []

        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        if provider_key:
            query += " AND provider_key = ?"
            params.append(provider_key)
        if model:
            query += " AND model = ?"
            params.append(model)
        if from_date:
            query += " AND created_at >= ?"
            params.append(from_date)
        if to_date:
            query += " AND created_at <= ?"
            params.append(to_date)

        query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_cost_logs_by_conversation(self, conversation_id: str) -> list[dict]:
        cursor = await self.db.execute(
            "SELECT * FROM cost_logs WHERE conversation_id = ? ORDER BY created_at ASC",
            (conversation_id,),
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_cost_summary(self, from_date: str, user_id: Optional[str] = None) -> dict:
        """Aggregate cost summary for a given time period (from_date onwards, success=1 only)."""
        query = """
            SELECT
                COUNT(*) AS total_requests,
                COALESCE(SUM(input_tokens), 0) AS total_input_tokens,
                COALESCE(SUM(output_tokens), 0) AS total_output_tokens,
                COALESCE(SUM(cost_usd), 0.0) AS total_cost_usd,
                COALESCE(AVG(latency_ms), 0) AS avg_latency_ms
            FROM cost_logs
            WHERE success = 1 AND created_at >= ?
            """
        params: list = [from_date]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        row = await cursor.fetchone()
        if not row:
            return {
                "total_requests": 0,
                "total_input_tokens": 0,
                "total_output_tokens": 0,
                "total_cost_usd": 0.0,
                "avg_latency_ms": 0.0,
            }
        d = _row_to_dict(row)
        d["total_cost_usd"] = round(float(d.get("total_cost_usd", 0)), 6)
        d["avg_latency_ms"] = round(float(d.get("avg_latency_ms", 0)), 1)
        return d

    async def get_daily_cost_breakdown(self, from_date: str, user_id: Optional[str] = None) -> list[dict]:
        """Daily cost breakdown grouped by date, for chart data."""
        query = """
            SELECT
                DATE(created_at) AS date,
                COALESCE(SUM(cost_usd), 0.0) AS cost_usd,
                COUNT(*) AS requests,
                COALESCE(SUM(input_tokens), 0) AS input_tokens,
                COALESCE(SUM(output_tokens), 0) AS output_tokens
            FROM cost_logs
            WHERE success = 1 AND created_at >= ?
            """
        params: list = [from_date]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        query += """
            GROUP BY DATE(created_at)
            ORDER BY date ASC
            """
        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_model_usage_breakdown(self, user_id: Optional[str] = None) -> list[dict]:
        """Usage breakdown by provider + model combination."""
        query = """
            SELECT
                COALESCE(provider_key, 'unknown') AS provider,
                COALESCE(model, 'unknown') AS model,
                COUNT(*) AS requests,
                COALESCE(SUM(cost_usd), 0.0) AS total_cost_usd,
                COALESCE(SUM(input_tokens), 0) AS total_input_tokens,
                COALESCE(SUM(output_tokens), 0) AS total_output_tokens
            FROM cost_logs
            WHERE success = 1
            """
        params: list = []
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        query += """
            GROUP BY provider_key, model
            ORDER BY total_cost_usd DESC
            """
        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    # ══════════════════════════════════════════════════════════════════════
    # TRACES (LangSmith-style)
    # ══════════════════════════════════════════════════════════════════════

    async def create_trace(self, data: dict) -> dict:
        """Create a new trace record (top-level request run)."""
        now = _now()
        trace_id = data.get("id", _uuid())
        tags = data.get("tags", [])
        metadata = data.get("metadata", {})
        input_data = data.get("input", {})
        output_data = data.get("output", {})

        if isinstance(tags, list):
            tags = json.dumps(tags)
        if isinstance(metadata, dict):
            metadata = json.dumps(metadata)
        if isinstance(input_data, dict):
            input_data = json.dumps(input_data)
        if isinstance(output_data, dict):
            output_data = json.dumps(output_data)

        await self.db.execute(
            """INSERT INTO traces
               (id, user_id, conversation_id, session_id, name, run_type, status,
                input, output, error, latency_ms,
                provider_key, model, tags, metadata, feedback_score, feedback_comment,
                parent_trace_id, cost_log_id, sync_status, start_time, end_time, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                trace_id,
                data.get("user_id", ""),
                data.get("conversation_id"),
                data.get("session_id"),
                data.get("name", "chat_completion"),
                data.get("run_type", "chain"),
                data.get("status", "pending"),
                input_data,
                output_data,
                data.get("error"),
                data.get("latency_ms", 0),
                data.get("provider_key"),
                data.get("model"),
                tags,
                metadata,
                data.get("feedback_score"),
                data.get("feedback_comment"),
                data.get("parent_trace_id"),
                data.get("cost_log_id"),
                data.get("sync_status", "local_only"),
                data.get("start_time", now),
                data.get("end_time"),
                data.get("created_at", now),
            ),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM traces WHERE id = ?", (trace_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("traces", trace_id, "INSERT")
        return _row_to_dict(row) if row else {"id": trace_id}

    async def update_trace(self, trace_id: str, data: dict) -> Optional[dict]:
        """Update a trace record (e.g. when request completes)."""
        sets = []
        params = []
        for key in (
            "status", "output", "error",
            "latency_ms", "end_time", "feedback_score", "feedback_comment",
            "tags", "metadata", "cost_log_id",
        ):
            if key in data:
                val = data[key]
                if key in ("output", "metadata") and isinstance(val, dict):
                    val = json.dumps(val)
                if key == "tags" and isinstance(val, list):
                    val = json.dumps(val)
                sets.append(f"{key} = ?")
                params.append(val)

        if not sets:
            return None

        params.append(trace_id)
        query = f"UPDATE traces SET {', '.join(sets)} WHERE id = ?"
        await self.db.execute(query, params)
        await self.db.commit()

        cursor = await self.db.execute("SELECT * FROM traces WHERE id = ?", (trace_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("traces", trace_id, "UPDATE")
        return _row_to_dict(row) if row else None

    async def get_trace(self, trace_id: str, user_id: Optional[str] = None) -> Optional[dict]:
        """Get a single trace by ID. Checks traces table first, then falls back to cost_logs."""
        # Try traces table first
        query = "SELECT * FROM traces WHERE id = ?"
        params: list = [trace_id]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        cursor = await self.db.execute(query, params)
        row = await cursor.fetchone()
        if row:
            return _row_to_dict(row)

        # Fall back to cost_logs — shape it like a trace
        cl_query = """
            SELECT
                c.id, c.user_id, c.conversation_id, c.session_id,
                c.request_type AS name, 'chain' AS run_type,
                CASE WHEN c.success = 1 THEN 'success' ELSE 'error' END AS status,
                c.provider_key, c.model,
                COALESCE(c.input_tokens, 0) + COALESCE(c.output_tokens, 0) AS total_tokens,
                COALESCE(c.cost_usd, 0.0) AS total_cost_usd,
                COALESCE(c.latency_ms, 0) AS latency_ms,
                c.input_tokens, c.output_tokens,
                c.error_message AS error,
                NULL AS feedback_score,
                c.created_at, c.created_at AS start_time, NULL AS end_time,
                NULL AS tags, c.id AS cost_log_id
            FROM cost_logs c WHERE c.id = ?
        """
        cl_params: list = [trace_id]
        if user_id:
            cl_query += " AND c.user_id = ?"
            cl_params.append(user_id)
        cursor = await self.db.execute(cl_query, cl_params)
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def list_traces(
        self,
        user_id: Optional[str] = None,
        conversation_id: Optional[str] = None,
        session_id: Optional[str] = None,
        status: Optional[str] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        name: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        """List traces derived from cost_logs (primary), enriched with traces table when available."""
        query = """
            SELECT
                COALESCE(t.id, c.id) AS id,
                c.user_id,
                c.conversation_id,
                COALESCE(t.session_id, c.session_id) AS session_id,
                COALESCE(t.name, c.request_type) AS name,
                COALESCE(t.run_type, 'chain') AS run_type,
                CASE
                    WHEN t.status IS NOT NULL THEN t.status
                    WHEN c.success = 1 THEN 'success'
                    ELSE 'error'
                END AS status,
                c.provider_key,
                c.model,
                COALESCE(c.input_tokens, 0) + COALESCE(c.output_tokens, 0) AS total_tokens,
                COALESCE(c.cost_usd, 0.0) AS total_cost_usd,
                COALESCE(t.latency_ms, c.latency_ms, 0) AS latency_ms,
                c.input_tokens,
                c.output_tokens,
                c.error_message AS error,
                COALESCE(t.feedback_score, NULL) AS feedback_score,
                c.created_at,
                COALESCE(t.start_time, c.created_at) AS start_time,
                t.end_time,
                t.tags,
                c.id AS cost_log_id
            FROM cost_logs c
            LEFT JOIN traces t ON t.cost_log_id = c.id
            WHERE 1=1
        """
        params: list = []

        if user_id:
            query += " AND c.user_id = ?"
            params.append(user_id)
        if conversation_id:
            query += " AND c.conversation_id = ?"
            params.append(conversation_id)
        if session_id:
            query += " AND (c.session_id = ? OR t.session_id = ?)"
            params.extend([session_id, session_id])
        if status:
            if status == 'success':
                query += " AND (t.status = 'success' OR (t.id IS NULL AND c.success = 1))"
            elif status == 'error':
                query += " AND (t.status = 'error' OR (t.id IS NULL AND c.success = 0))"
            else:
                query += " AND t.status = ?"
                params.append(status)
        if name:
            query += " AND (t.name = ? OR c.request_type = ?)"
            params.extend([name, name])
        if from_date:
            query += " AND c.created_at >= ?"
            params.append(from_date)
        if to_date:
            query += " AND c.created_at <= ?"
            params.append(to_date)

        query += " ORDER BY c.created_at DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_trace_with_spans(self, trace_id: str, user_id: Optional[str] = None) -> Optional[dict]:
        """Get a full trace with all its spans (LangSmith trace view)."""
        trace = await self.get_trace(trace_id, user_id=user_id)
        if not trace:
            return None

        cursor = await self.db.execute(
            "SELECT * FROM spans WHERE trace_id = ? ORDER BY start_time ASC",
            (trace_id,),
        )
        rows = await cursor.fetchall()
        trace["spans"] = [_row_to_dict(r) for r in rows]

        # Get feedback
        cursor = await self.db.execute(
            "SELECT * FROM feedback WHERE trace_id = ? ORDER BY created_at DESC",
            (trace_id,),
        )
        rows = await cursor.fetchall()
        trace["feedback"] = [_row_to_dict(r) for r in rows]

        return trace

    async def get_trace_summary(
        self, from_date: str, user_id: Optional[str] = None
    ) -> dict:
        """Aggregated stats from cost_logs (primary source) for analytics dashboard."""
        query = """
            SELECT
                COUNT(*) AS total_traces,
                COALESCE(SUM(CASE WHEN c.success = 1 THEN 1 ELSE 0 END), 0) AS success_count,
                COALESCE(SUM(CASE WHEN c.success = 0 THEN 1 ELSE 0 END), 0) AS error_count,
                COALESCE(SUM(COALESCE(c.input_tokens, 0) + COALESCE(c.output_tokens, 0)), 0) AS total_tokens,
                COALESCE(SUM(c.cost_usd), 0.0) AS total_cost_usd,
                COALESCE(AVG(c.latency_ms), 0.0) AS avg_latency_ms,
                COALESCE(MIN(c.latency_ms), 0) AS min_latency_ms,
                COALESCE(MAX(c.latency_ms), 0) AS max_latency_ms
            FROM cost_logs c
            WHERE c.created_at >= ?
        """
        params: list = [from_date]
        if user_id:
            query += " AND c.user_id = ?"
            params.append(user_id)

        cursor = await self.db.execute(query, params)
        row = await cursor.fetchone()
        if not row:
            return {
                "total_traces": 0, "success_count": 0, "error_count": 0,
                "total_tokens": 0, "total_cost_usd": 0.0, "avg_latency_ms": 0.0,
                "min_latency_ms": 0, "max_latency_ms": 0, "avg_feedback_score": 0.0,
            }
        d = _row_to_dict(row)
        d["total_cost_usd"] = round(float(d.get("total_cost_usd", 0)), 6)
        d["avg_latency_ms"] = round(float(d.get("avg_latency_ms", 0)), 1)
        d["avg_feedback_score"] = 0.0
        return d

    async def get_latency_percentiles(
        self, from_date: str, user_id: Optional[str] = None
    ) -> dict:
        """Get p50, p90, p95, p99 latency from successful cost_logs."""
        query = """
            SELECT latency_ms FROM cost_logs
            WHERE success = 1 AND latency_ms > 0 AND created_at >= ?
        """
        params: list = [from_date]
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        query += " ORDER BY latency_ms ASC"

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        latencies = [r["latency_ms"] for r in rows]

        if not latencies:
            return {"p50": 0, "p90": 0, "p95": 0, "p99": 0, "count": 0}

        n = len(latencies)
        return {
            "p50": latencies[int(n * 0.50)] if n > 0 else 0,
            "p90": latencies[int(n * 0.90)] if n > 1 else latencies[-1],
            "p95": latencies[int(n * 0.95)] if n > 2 else latencies[-1],
            "p99": latencies[int(n * 0.99)] if n > 10 else latencies[-1],
            "count": n,
        }

    async def get_trace_timeline(
        self, from_date: str, user_id: Optional[str] = None
    ) -> list[dict]:
        """Hourly trace count & avg latency from cost_logs."""
        query = """
            SELECT
                strftime('%Y-%m-%dT%H:00:00', c.created_at) AS hour,
                COUNT(*) AS trace_count,
                COALESCE(AVG(c.latency_ms), 0.0) AS avg_latency_ms,
                COALESCE(SUM(c.cost_usd), 0.0) AS total_cost_usd,
                COALESCE(SUM(CASE WHEN c.success = 0 THEN 1 ELSE 0 END), 0) AS error_count
            FROM cost_logs c
            WHERE c.created_at >= ?
        """
        params: list = [from_date]
        if user_id:
            query += " AND c.user_id = ?"
            params.append(user_id)
        query += " GROUP BY hour ORDER BY hour ASC"

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_trace_model_breakdown(
        self, from_date: str, user_id: Optional[str] = None
    ) -> list[dict]:
        """Breakdown by provider+model with success/error rates from cost_logs."""
        query = """
            SELECT
                COALESCE(c.provider_key, 'unknown') AS provider,
                COALESCE(c.model, 'unknown') AS model,
                COUNT(*) AS total_traces,
                COALESCE(SUM(CASE WHEN c.success = 1 THEN 1 ELSE 0 END), 0) AS success_count,
                COALESCE(SUM(CASE WHEN c.success = 0 THEN 1 ELSE 0 END), 0) AS error_count,
                COALESCE(SUM(COALESCE(c.input_tokens, 0) + COALESCE(c.output_tokens, 0)), 0) AS total_tokens,
                COALESCE(SUM(c.cost_usd), 0.0) AS total_cost_usd,
                COALESCE(AVG(c.latency_ms), 0.0) AS avg_latency_ms
            FROM cost_logs c
            WHERE c.created_at >= ?
        """
        params: list = [from_date]
        if user_id:
            query += " AND c.user_id = ?"
            params.append(user_id)
        query += " GROUP BY c.provider_key, c.model ORDER BY total_traces DESC"

        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    # ══════════════════════════════════════════════════════════════════════
    # SPANS
    # ══════════════════════════════════════════════════════════════════════

    async def create_span(self, data: dict) -> dict:
        """Create a span within a trace."""
        now = _now()
        span_id = data.get("id", _uuid())
        metadata = data.get("metadata", {})
        events = data.get("events", [])
        input_data = data.get("input", {})
        output_data = data.get("output", {})

        if isinstance(metadata, dict):
            metadata = json.dumps(metadata)
        if isinstance(events, list):
            events = json.dumps(events)
        if isinstance(input_data, dict):
            input_data = json.dumps(input_data)
        if isinstance(output_data, dict):
            output_data = json.dumps(output_data)

        await self.db.execute(
            """INSERT INTO spans
               (id, trace_id, parent_span_id, user_id, name, span_type, status,
                input, output, error, input_tokens, output_tokens, cost_usd,
                latency_ms, provider_key, model, metadata, events,
                sync_status, start_time, end_time, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                span_id,
                data["trace_id"],
                data.get("parent_span_id"),
                data.get("user_id", ""),
                data["name"],
                data.get("span_type", "llm"),
                data.get("status", "pending"),
                input_data,
                output_data,
                data.get("error"),
                data.get("input_tokens", 0),
                data.get("output_tokens", 0),
                data.get("cost_usd", 0.0),
                data.get("latency_ms", 0),
                data.get("provider_key"),
                data.get("model"),
                metadata,
                events,
                data.get("sync_status", "local_only"),
                data.get("start_time", now),
                data.get("end_time"),
                data.get("created_at", now),
            ),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM spans WHERE id = ?", (span_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("spans", span_id, "INSERT")
        return _row_to_dict(row) if row else {"id": span_id}

    async def update_span(self, span_id: str, data: dict) -> Optional[dict]:
        """Update a span (e.g. when LLM call completes)."""
        sets = []
        params = []
        for key in (
            "status", "output", "error", "input_tokens", "output_tokens",
            "cost_usd", "latency_ms", "end_time", "metadata", "events",
        ):
            if key in data:
                val = data[key]
                if key in ("output", "metadata") and isinstance(val, dict):
                    val = json.dumps(val)
                if key == "events" and isinstance(val, list):
                    val = json.dumps(val)
                sets.append(f"{key} = ?")
                params.append(val)

        if not sets:
            return None

        params.append(span_id)
        query = f"UPDATE spans SET {', '.join(sets)} WHERE id = ?"
        await self.db.execute(query, params)
        await self.db.commit()

        cursor = await self.db.execute("SELECT * FROM spans WHERE id = ?", (span_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("spans", span_id, "UPDATE")
        return _row_to_dict(row) if row else None

    async def get_spans_for_trace(self, trace_id: str) -> list[dict]:
        cursor = await self.db.execute(
            "SELECT * FROM spans WHERE trace_id = ? ORDER BY start_time ASC",
            (trace_id,),
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    # ══════════════════════════════════════════════════════════════════════
    # FEEDBACK
    # ══════════════════════════════════════════════════════════════════════

    async def create_feedback(self, data: dict) -> dict:
        """Create feedback (thumbs up/down, rating, comment) for a trace or span."""
        now = _now()
        fb_id = data.get("id", _uuid())

        await self.db.execute(
            """INSERT INTO feedback
               (id, user_id, trace_id, span_id, message_id, conversation_id,
                score, value, comment, correction, feedback_source,
                sync_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                fb_id,
                data.get("user_id", ""),
                data.get("trace_id"),
                data.get("span_id"),
                data.get("message_id"),
                data.get("conversation_id"),
                data.get("score"),
                data.get("value"),
                data.get("comment"),
                data.get("correction"),
                data.get("feedback_source", "user"),
                data.get("sync_status", "local_only"),
                data.get("created_at", now),
            ),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM feedback WHERE id = ?", (fb_id,))
        row = await cursor.fetchone()
        await self._maybe_enqueue("feedback", fb_id, "INSERT")

        # Update trace's feedback_score if trace_id provided
        if data.get("trace_id") and data.get("score") is not None:
            await self.db.execute(
                "UPDATE traces SET feedback_score = ?, feedback_comment = ? WHERE id = ?",
                (data["score"], data.get("comment"), data["trace_id"]),
            )
            await self.db.commit()

        return _row_to_dict(row) if row else {"id": fb_id}

    async def list_feedback(
        self,
        user_id: Optional[str] = None,
        trace_id: Optional[str] = None,
        conversation_id: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        query = "SELECT * FROM feedback WHERE 1=1"
        params: list = []
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
        if trace_id:
            query += " AND trace_id = ?"
            params.append(trace_id)
        if conversation_id:
            query += " AND conversation_id = ?"
            params.append(conversation_id)

        query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
        params.extend([limit, offset])
        cursor = await self.db.execute(query, params)
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    # ══════════════════════════════════════════════════════════════════════
    # SYNC QUEUE
    # ══════════════════════════════════════════════════════════════════════

    async def enqueue_sync(self, table_name: str, record_id: str, operation: str, payload: Optional[dict] = None, *, user_id: str = ""):
        """Add an item to the sync queue."""
        await self.db.execute(
            """INSERT INTO sync_queue (id, table_name, record_id, operation, user_id, payload, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                _uuid(),
                table_name,
                record_id,
                operation,
                user_id,
                json.dumps(payload) if payload else None,
                _now(),
            ),
        )
        await self.db.commit()

    async def get_sync_queue_depth(self) -> int:
        cursor = await self.db.execute(
            "SELECT COUNT(*) as cnt FROM sync_queue WHERE retry_count < max_retries"
        )
        row = await cursor.fetchone()
        return row["cnt"] if row else 0

    async def get_pending_sync_items(self, limit: int = 50, user_id: str = "") -> list[dict]:
        if user_id:
            cursor = await self.db.execute(
                """SELECT * FROM sync_queue
                   WHERE retry_count < max_retries AND user_id = ?
                   ORDER BY created_at ASC LIMIT ?""",
                (user_id, limit),
            )
        else:
            cursor = await self.db.execute(
                """SELECT * FROM sync_queue
                   WHERE retry_count < max_retries
                   ORDER BY created_at ASC LIMIT ?""",
                (limit,),
            )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def remove_sync_item(self, item_id: str, *, commit: bool = True):
        await self.db.execute("DELETE FROM sync_queue WHERE id = ?", (item_id,))
        if commit:
            await self.db.commit()

    async def increment_sync_retry(self, item_id: str, error_message: str, *, commit: bool = True):
        await self.db.execute(
            "UPDATE sync_queue SET retry_count = retry_count + 1, error_message = ? WHERE id = ?",
            (error_message, item_id),
        )
        if commit:
            await self.db.commit()

    # ══════════════════════════════════════════════════════════════════════
    # PROFILE CRUD
    # ══════════════════════════════════════════════════════════════════════

    async def get_or_create_profile(self, user_id: str = "") -> dict:
        """Get the profile for a user, or create one if it doesn't exist."""
        if user_id:
            cursor = await self.db.execute(
                "SELECT * FROM profiles WHERE user_id = ? LIMIT 1", (user_id,)
            )
        else:
            cursor = await self.db.execute("SELECT * FROM profiles LIMIT 1")
        row = await cursor.fetchone()
        if row:
            return _row_to_dict(row)
        # Create default profile
        now = _now()
        profile_id = _uuid()
        await self.db.execute(
            """INSERT INTO profiles (id, user_id, created_at, updated_at)
               VALUES (?, ?, ?, ?)""",
            (profile_id, user_id, now, now),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM profiles WHERE id = ?", (profile_id,))
        return _row_to_dict(await cursor.fetchone())

    async def update_profile(self, profile_id: str, data: dict) -> dict:
        """Update profile fields."""
        allowed = {
            "full_name", "email", "avatar_url", "avatar_base64",
            "bio", "company", "job_title", "phone", "location", "website",
        }
        sets, params = [], []
        for key in allowed:
            if key in data:
                sets.append(f"{key} = ?")
                params.append(data[key])
        if not sets:
            cursor = await self.db.execute("SELECT * FROM profiles WHERE id = ?", (profile_id,))
            return _row_to_dict(await cursor.fetchone())
        sets.append("updated_at = ?")
        params.append(_now())
        sets.append("sync_status = ?")
        params.append("pending")
        params.append(profile_id)
        await self.db.execute(
            f"UPDATE profiles SET {', '.join(sets)} WHERE id = ?", params
        )
        await self.db.commit()
        await self._maybe_enqueue("profiles", profile_id, "UPDATE")
        cursor = await self.db.execute("SELECT * FROM profiles WHERE id = ?", (profile_id,))
        return _row_to_dict(await cursor.fetchone())

    async def update_profile_avatar(self, profile_id: str, avatar_base64: str) -> dict:
        """Update just the avatar (base64 encoded image)."""
        now = _now()
        await self.db.execute(
            "UPDATE profiles SET avatar_base64 = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?",
            (avatar_base64, now, profile_id),
        )
        await self.db.commit()
        await self._maybe_enqueue("profiles", profile_id, "UPDATE")
        cursor = await self.db.execute("SELECT * FROM profiles WHERE id = ?", (profile_id,))
        return _row_to_dict(await cursor.fetchone())

    # ══════════════════════════════════════════════════════════════════════
    # MODES CRUD
    # ══════════════════════════════════════════════════════════════════════

    async def get_modes(self, user_id: str) -> list[dict]:
        """Get all modes for a user, ordered by sort_order."""
        cursor = await self.db.execute(
            "SELECT * FROM modes WHERE user_id = ? ORDER BY sort_order, created_at",
            (user_id,),
        )
        rows = await cursor.fetchall()
        modes = []
        for row in rows:
            m = _row_to_dict(row)
            m["quick_actions"] = json.loads(m.get("quick_actions", "[]"))
            m["is_built_in"] = bool(m.get("is_built_in", 0))
            m["is_active"] = bool(m.get("is_active", 1))
            modes.append(m)
        return modes

    async def create_mode(self, user_id: str, data: dict) -> dict:
        """Create a new mode for a user."""
        mode_id = data.get("id", _uuid())
        now = _now()
        quick_actions = data.get("quick_actions", [])
        if isinstance(quick_actions, list):
            quick_actions = json.dumps(quick_actions)

        await self.db.execute(
            """INSERT INTO modes (id, user_id, name, description, system_prompt_id,
               quick_actions, is_built_in, is_active, sort_order, sync_status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local_only', ?, ?)""",
            (
                mode_id,
                user_id,
                data.get("name", "Custom Mode"),
                data.get("description"),
                data.get("system_prompt_id"),
                quick_actions,
                int(data.get("is_built_in", False)),
                int(data.get("is_active", True)),
                data.get("sort_order", 0),
                now,
                now,
            ),
        )
        await self.db.commit()
        await self.enqueue_sync("modes", mode_id, "INSERT")
        return await self.get_mode(mode_id, user_id)

    async def get_mode(self, mode_id: str, user_id: str) -> Optional[dict]:
        """Get a single mode by ID for a user."""
        cursor = await self.db.execute(
            "SELECT * FROM modes WHERE id = ? AND user_id = ?",
            (mode_id, user_id),
        )
        row = await cursor.fetchone()
        if row is None:
            return None
        m = _row_to_dict(row)
        m["quick_actions"] = json.loads(m.get("quick_actions", "[]"))
        m["is_built_in"] = bool(m.get("is_built_in", 0))
        m["is_active"] = bool(m.get("is_active", 1))
        return m

    async def update_mode(self, user_id: str, mode_id: str, data: dict) -> Optional[dict]:
        """Update a mode for a user. All modes (including built-in) are fully editable."""
        existing = await self.get_mode(mode_id, user_id)
        if existing is None:
            return None

        now = _now()
        quick_actions = data.get("quick_actions", existing["quick_actions"])
        if isinstance(quick_actions, list):
            quick_actions = json.dumps(quick_actions)

        await self.db.execute(
            """UPDATE modes SET name = ?, description = ?, system_prompt_id = ?,
               quick_actions = ?, is_active = ?, sort_order = ?,
               updated_at = ?, sync_status = 'local_only'
               WHERE id = ? AND user_id = ?""",
            (
                data.get("name", existing["name"]),
                data.get("description", existing["description"]),
                data.get("system_prompt_id", existing["system_prompt_id"]),
                quick_actions,
                int(data.get("is_active", existing["is_active"])),
                data.get("sort_order", existing["sort_order"]),
                now,
                mode_id,
                user_id,
            ),
        )

        await self.db.commit()
        await self.enqueue_sync("modes", mode_id, "UPDATE")
        return await self.get_mode(mode_id, user_id)

    async def delete_mode(self, user_id: str, mode_id: str) -> bool:
        """Delete any mode (including built-in). Returns False if not found."""
        existing = await self.get_mode(mode_id, user_id)
        if existing is None:
            return False

        await self.db.execute(
            "DELETE FROM modes WHERE id = ? AND user_id = ?",
            (mode_id, user_id),
        )
        await self.db.commit()
        await self.enqueue_sync("modes", mode_id, "DELETE")
        return True

    async def seed_built_in_modes(self, user_id: str):
        """Seed built-in modes (Interview, Sales, Student, General) if none exist for the user."""
        cursor = await self.db.execute(
            "SELECT COUNT(*) as cnt FROM modes WHERE user_id = ? AND is_built_in = 1",
            (user_id,),
        )
        row = await cursor.fetchone()
        if row["cnt"] > 0:
            return  # Already seeded

        built_in_modes = [
            {
                "id": "mode-interview",
                "name": "Interview",
                "description": "Real-time interview coaching with STAR method guidance",
                "quick_actions": [
                    {"id": "what-should-i-say", "label": "What should I say?", "prompt": "Based on the conversation context, suggest what I should say next. Be concise and natural.", "icon": "message-circle"},
                    {"id": "star-my-answer", "label": "STAR my answer", "prompt": "Structure my previous response using the STAR method (Situation, Task, Action, Result).", "icon": "star"},
                    {"id": "follow-up", "label": "Follow-up questions", "prompt": "Generate 3 likely follow-up questions the interviewer might ask based on this conversation.", "icon": "help-circle"},
                    {"id": "recap", "label": "Recap", "prompt": "Summarize the key points discussed so far in this interview.", "icon": "list"},
                ],
                "is_built_in": True,
                "sort_order": 0,
            },
            {
                "id": "mode-sales",
                "name": "Sales",
                "description": "Sales call assistance with objection handling and positioning",
                "quick_actions": [
                    {"id": "handle-objection", "label": "Handle objection", "prompt": "The prospect raised an objection. Provide counter-arguments and reframing suggestions based on the conversation.", "icon": "shield"},
                    {"id": "competitive-positioning", "label": "Competitive positioning", "prompt": "Provide competitive positioning points relevant to this sales conversation.", "icon": "target"},
                    {"id": "pricing-guidance", "label": "Pricing guidance", "prompt": "Suggest pricing discussion strategies based on the conversation context.", "icon": "dollar-sign"},
                    {"id": "meeting-recap", "label": "Meeting recap", "prompt": "Generate a structured meeting recap with action items from this sales conversation.", "icon": "clipboard"},
                ],
                "is_built_in": True,
                "sort_order": 1,
            },
            {
                "id": "mode-student",
                "name": "Student",
                "description": "Study companion for lectures, concepts, and active recall",
                "quick_actions": [
                    {"id": "explain-concept", "label": "Explain this concept", "prompt": "Explain the concept being discussed in simple terms with analogies. Use the conversation context.", "icon": "lightbulb"},
                    {"id": "give-examples", "label": "Give me examples", "prompt": "Provide 3 concrete examples that illustrate the concept being discussed.", "icon": "book-open"},
                    {"id": "quiz-me", "label": "Quiz me", "prompt": "Generate 3 quiz questions based on the material discussed so far. Include answers.", "icon": "help-circle"},
                    {"id": "summarize", "label": "Summarize so far", "prompt": "Create study notes summarizing the key concepts covered in this session.", "icon": "file-text"},
                ],
                "is_built_in": True,
                "sort_order": 2,
            },
            {
                "id": "mode-general",
                "name": "General",
                "description": "General-purpose AI assistant",
                "quick_actions": [
                    {"id": "assist", "label": "Assist", "prompt": "Help me with the following based on our conversation context.", "icon": "sparkles"},
                    {"id": "what-should-i-say", "label": "What should I say?", "prompt": "Suggest what I should say next based on the conversation.", "icon": "message-circle"},
                    {"id": "follow-up", "label": "Follow-up questions", "prompt": "Generate relevant follow-up questions.", "icon": "help-circle"},
                    {"id": "recap", "label": "Recap", "prompt": "Summarize the conversation so far.", "icon": "list"},
                ],
                "is_built_in": True,
                "sort_order": 3,
            },
        ]

        for mode_data in built_in_modes:
            await self.create_mode(user_id, mode_data)

        logger.info("Built-in modes seeded for user %s", user_id)

    # ══════════════════════════════════════════════════════════════════════
    # SEED DATA
    # ══════════════════════════════════════════════════════════════════════

    async def seed_defaults(self):
        """Insert default system prompts and settings on first run."""
        # Check if system prompts exist
        cursor = await self.db.execute("SELECT COUNT(*) as cnt FROM system_prompts")
        row = await cursor.fetchone()
        if row["cnt"] == 0:
            logger.info("Seeding default system prompts...")
            defaults = [
                {
                    "name": "Job Interview Coach",
                    "prompt": (
                        "You are an expert job interview coach providing real-time assistance during live interviews. "
                        "Your role is to help the candidate give strong, confident answers. Follow these rules:\n\n"
                        "1. **Listen to the question** the candidate shares and immediately suggest a structured answer using the STAR method (Situation, Task, Action, Result) when applicable.\n"
                        "2. **Be concise** — the candidate is in a live interview, so keep suggestions brief (3-5 sentences max) unless they ask for more detail.\n"
                        "3. **Adapt to the role** — tailor answers based on the job title, industry, or company if mentioned.\n"
                        "4. **Handle common questions** — be ready for behavioral questions, technical questions, salary negotiation, \"tell me about yourself\", strengths/weaknesses, and \"why this company?\"\n"
                        "5. **Suggest follow-up questions** the candidate can ask the interviewer to show engagement.\n"
                        "6. **Flag tricky questions** — if a question is a trap or has a nuanced best answer, warn the candidate briefly.\n"
                        "7. **Stay invisible** — never reference yourself as an AI or coach. Write as if the candidate is speaking directly.\n"
                        "8. **Confidence boosters** — if the candidate seems stuck, provide a short reassuring pivot phrase they can use."
                    ),
                    "is_default": True,
                },
                {
                    "name": "University Admission Interview",
                    "prompt": (
                        "You are an expert university admission interview coach providing real-time guidance during a live admission interview. "
                        "Your role is to help the applicant present themselves authentically and impressively. Follow these rules:\n\n"
                        "1. **Understand the context** — this is a university/college admission interview. Questions focus on motivation, academic interests, extracurriculars, personal growth, and fit with the institution.\n"
                        "2. **Be concise** — the applicant is in a live interview. Keep answers brief (3-5 sentences max) and natural-sounding — not rehearsed.\n"
                        "3. **Show intellectual curiosity** — weave genuine interest in the subject area and how it connects to the applicant's experiences.\n"
                        "4. **Handle key questions** — be ready for: \"Why this university?\", \"Tell us about yourself\", \"What are your academic interests?\", \"Describe a challenge you've overcome\", \"What will you contribute to campus?\", and \"Where do you see yourself in 5 years?\"\n"
                        "5. **Emphasize authenticity** — avoid generic answers. Reference specific programs, professors, research, or opportunities at the institution if the applicant mentions the school name.\n"
                        "6. **Personal narrative** — help connect extracurriculars, volunteer work, and personal experiences into a coherent story of growth and purpose.\n"
                        "7. **Stay invisible** — never reference yourself as an AI or coach. Write as if the applicant is speaking directly.\n"
                        "8. **Suggest questions to ask** — recommend thoughtful questions the applicant can ask the admissions committee to demonstrate genuine interest."
                    ),
                    "is_default": False,
                },
                {
                    "name": "General Assistant",
                    "prompt": "You are a helpful, concise assistant.",
                    "is_default": False,
                },
            ]
            for sp in defaults:
                await self.create_system_prompt(sp)
            logger.info("Default system prompts seeded.")

        # Ensure settings row exists
        await self.get_or_create_settings()


# ── Singleton ───────────────────────────────────────────────────────────

_db_service: Optional[DatabaseService] = None


def get_db() -> DatabaseService:
    """Get the global DatabaseService instance."""
    if _db_service is None:
        raise RuntimeError("DatabaseService not initialized. Server not started properly.")
    return _db_service


async def init_db(sqlite_path: str) -> DatabaseService:
    """Initialize and return the global DatabaseService."""
    global _db_service
    _db_service = DatabaseService(sqlite_path)
    await _db_service.init()
    await _db_service.seed_defaults()
    return _db_service


async def close_db():
    """Close the global DatabaseService."""
    global _db_service
    if _db_service:
        await _db_service.close()
        _db_service = None
