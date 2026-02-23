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
    user_id TEXT,
    title TEXT NOT NULL DEFAULT 'New Conversation',
    provider_key TEXT,
    model TEXT,
    system_prompt_id TEXT,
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
    user_id TEXT,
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
    user_id TEXT,
    name TEXT NOT NULL,
    prompt TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    usage_count INTEGER NOT NULL DEFAULT 0,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_configs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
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
    user_id TEXT,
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
    user_id TEXT,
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
    user_id TEXT,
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
    backend_url TEXT DEFAULT 'http://localhost:8000',
    selected_provider_key TEXT,
    selected_model TEXT,
    selected_system_prompt_id TEXT,
    supabase_url TEXT,
    supabase_anon_key TEXT,
    supabase_sync_enabled INTEGER NOT NULL DEFAULT 0,
    supabase_sync_interval_sec INTEGER NOT NULL DEFAULT 30,
    sync_status TEXT NOT NULL DEFAULT 'local_only',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_queue (
    id TEXT PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    payload TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 5,
    error_message TEXT,
    created_at TEXT NOT NULL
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
        logger.info("SQLite database initialized successfully.")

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
        """Conditionally enqueue a sync item if sync is enabled."""
        if self._sync_enabled:
            await self.enqueue_sync(table_name, record_id, operation, payload)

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
                data.get("user_id"),
                data.get("title", "New Conversation"),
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

    async def get_conversation(self, conv_id: str) -> Optional[dict]:
        """Get a single conversation by ID (excludes soft-deleted)."""
        cursor = await self.db.execute(
            "SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL", (conv_id,)
        )
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def list_conversations(
        self,
        pinned: Optional[bool] = None,
        archived: Optional[bool] = None,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[dict]:
        """List active conversations with optional filters."""
        query = "SELECT * FROM conversations WHERE deleted_at IS NULL"
        params: list = []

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

    async def update_conversation(self, conv_id: str, data: dict) -> Optional[dict]:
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

        params.append(conv_id)
        await self.db.execute(
            f"UPDATE conversations SET {', '.join(sets)} WHERE id = ? AND deleted_at IS NULL",
            params,
        )
        await self.db.commit()
        await self._maybe_enqueue("conversations", conv_id, "UPDATE")
        return await self.get_conversation(conv_id)

    async def soft_delete_conversation(self, conv_id: str) -> Optional[dict]:
        """Soft-delete a conversation by setting deleted_at."""
        now = _now()
        await self.db.execute(
            """UPDATE conversations
               SET deleted_at = ?, updated_at = ?,
                   sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END
               WHERE id = ? AND deleted_at IS NULL""",
            (now, now, conv_id),
        )
        # Also soft-delete messages
        await self.db.execute(
            """UPDATE messages
               SET deleted_at = ?,
                   sync_status = CASE WHEN sync_status = 'synced' THEN 'pending' ELSE sync_status END
               WHERE conversation_id = ? AND deleted_at IS NULL""",
            (now, conv_id),
        )
        await self.db.commit()
        await self._maybe_enqueue("conversations", conv_id, "DELETE")
        # Return with deleted_at set (bypass the deleted_at IS NULL filter)
        cursor = await self.db.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def _update_conversation_aggregates(self, conversation_id: str):
        """Recalculate conversation aggregates from messages."""
        cursor = await self.db.execute(
            """SELECT
                 COUNT(*) as message_count,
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
                data.get("user_id"),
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

    async def list_messages(self, conversation_id: str) -> list[dict]:
        """List all active messages for a conversation, ordered by created_at."""
        cursor = await self.db.execute(
            """SELECT * FROM messages
               WHERE conversation_id = ? AND deleted_at IS NULL
               ORDER BY created_at ASC""",
            (conversation_id,),
        )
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
                data.get("user_id"),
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

    async def get_system_prompt(self, sp_id: str) -> Optional[dict]:
        cursor = await self.db.execute("SELECT * FROM system_prompts WHERE id = ?", (sp_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def list_system_prompts(self) -> list[dict]:
        cursor = await self.db.execute(
            "SELECT * FROM system_prompts ORDER BY is_default DESC, created_at ASC"
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def update_system_prompt(self, sp_id: str, data: dict) -> Optional[dict]:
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

        params.append(sp_id)
        await self.db.execute(
            f"UPDATE system_prompts SET {', '.join(sets)} WHERE id = ?", params
        )
        await self.db.commit()
        await self._maybe_enqueue("system_prompts", sp_id, "UPDATE")
        return await self.get_system_prompt(sp_id)

    async def delete_system_prompt(self, sp_id: str) -> bool:
        cursor = await self.db.execute("DELETE FROM system_prompts WHERE id = ?", (sp_id,))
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
                data.get("user_id"),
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

    async def list_provider_configs(self) -> list[dict]:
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

    async def update_provider_config(self, pc_id: str, data: dict) -> Optional[dict]:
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

        params.append(pc_id)
        await self.db.execute(
            f"UPDATE provider_configs SET {', '.join(sets)} WHERE id = ?", params
        )
        await self.db.commit()
        await self._maybe_enqueue("provider_configs", pc_id, "UPDATE")
        return await self.get_provider_config(pc_id)

    async def delete_provider_config(self, pc_id: str) -> bool:
        cursor = await self.db.execute("DELETE FROM provider_configs WHERE id = ?", (pc_id,))
        await self.db.commit()
        deleted = cursor.rowcount > 0
        if deleted:
            await self._maybe_enqueue("provider_configs", pc_id, "DELETE")
        return deleted

    # ══════════════════════════════════════════════════════════════════════
    # USER SETTINGS
    # ══════════════════════════════════════════════════════════════════════

    async def get_or_create_settings(self) -> dict:
        """Get the user settings row, creating a default one if none exists."""
        cursor = await self.db.execute("SELECT * FROM user_settings LIMIT 1")
        row = await cursor.fetchone()
        if row:
            return _row_to_dict(row)
        # Create default
        now = _now()
        settings_id = _uuid()
        await self.db.execute(
            """INSERT INTO user_settings (id, created_at, updated_at) VALUES (?, ?, ?)""",
            (settings_id, now, now),
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM user_settings WHERE id = ?", (settings_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row)

    async def update_settings(self, data: dict) -> dict:
        """Update user settings. Creates default row first if needed."""
        current = await self.get_or_create_settings()
        sets = []
        params = []
        allowed = {
            "theme", "preferred_model", "language", "response_length",
            "auto_scroll", "overlay_opacity", "overlay_width", "autostart",
            "always_on_top", "app_icon_visible", "backend_url",
            "selected_provider_key", "selected_model", "selected_system_prompt_id",
            "supabase_url", "supabase_anon_key", "supabase_sync_enabled",
            "supabase_sync_interval_sec", "user_id",
        }
        for key, value in data.items():
            if key in allowed:
                if key in ("auto_scroll", "autostart", "always_on_top", "app_icon_visible", "supabase_sync_enabled"):
                    value = 1 if value else 0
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
        return await self.get_or_create_settings()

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
                data.get("user_id"),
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

    async def list_api_keys(self, provider_key: Optional[str] = None) -> list[dict]:
        if provider_key:
            cursor = await self.db.execute(
                "SELECT * FROM api_key_pool WHERE provider_key = ? ORDER BY created_at ASC",
                (provider_key,),
            )
        else:
            cursor = await self.db.execute("SELECT * FROM api_key_pool ORDER BY created_at ASC")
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

    async def update_api_key(self, key_id: str, data: dict) -> Optional[dict]:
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
        if not sets:
            cursor = await self.db.execute("SELECT * FROM api_key_pool WHERE id = ?", (key_id,))
            row = await cursor.fetchone()
            return _row_to_dict(row) if row else None

        params.append(key_id)
        await self.db.execute(
            f"UPDATE api_key_pool SET {', '.join(sets)} WHERE id = ?", params
        )
        await self.db.commit()
        cursor = await self.db.execute("SELECT * FROM api_key_pool WHERE id = ?", (key_id,))
        row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    async def delete_api_key(self, key_id: str) -> bool:
        cursor = await self.db.execute("DELETE FROM api_key_pool WHERE id = ?", (key_id,))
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
                data.get("user_id"),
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
        provider_key: Optional[str] = None,
        model: Optional[str] = None,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        query = "SELECT * FROM cost_logs WHERE 1=1"
        params: list = []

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

    async def get_cost_summary(self, from_date: str) -> dict:
        """Aggregate cost summary for a given time period (from_date onwards, success=1 only)."""
        cursor = await self.db.execute(
            """
            SELECT
                COUNT(*) AS total_requests,
                COALESCE(SUM(input_tokens), 0) AS total_input_tokens,
                COALESCE(SUM(output_tokens), 0) AS total_output_tokens,
                COALESCE(SUM(cost_usd), 0.0) AS total_cost_usd,
                COALESCE(AVG(latency_ms), 0) AS avg_latency_ms
            FROM cost_logs
            WHERE success = 1 AND created_at >= ?
            """,
            (from_date,),
        )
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

    async def get_daily_cost_breakdown(self, from_date: str) -> list[dict]:
        """Daily cost breakdown grouped by date, for chart data."""
        cursor = await self.db.execute(
            """
            SELECT
                DATE(created_at) AS date,
                COALESCE(SUM(cost_usd), 0.0) AS cost_usd,
                COUNT(*) AS requests,
                COALESCE(SUM(input_tokens), 0) AS input_tokens,
                COALESCE(SUM(output_tokens), 0) AS output_tokens
            FROM cost_logs
            WHERE success = 1 AND created_at >= ?
            GROUP BY DATE(created_at)
            ORDER BY date ASC
            """,
            (from_date,),
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def get_model_usage_breakdown(self) -> list[dict]:
        """Usage breakdown by provider + model combination."""
        cursor = await self.db.execute(
            """
            SELECT
                COALESCE(provider_key, 'unknown') AS provider,
                COALESCE(model, 'unknown') AS model,
                COUNT(*) AS requests,
                COALESCE(SUM(cost_usd), 0.0) AS total_cost_usd,
                COALESCE(SUM(input_tokens), 0) AS total_input_tokens,
                COALESCE(SUM(output_tokens), 0) AS total_output_tokens
            FROM cost_logs
            WHERE success = 1
            GROUP BY provider_key, model
            ORDER BY total_cost_usd DESC
            """
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    # ══════════════════════════════════════════════════════════════════════
    # SYNC QUEUE
    # ══════════════════════════════════════════════════════════════════════

    async def enqueue_sync(self, table_name: str, record_id: str, operation: str, payload: Optional[dict] = None):
        """Add an item to the sync queue."""
        await self.db.execute(
            """INSERT INTO sync_queue (id, table_name, record_id, operation, payload, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                _uuid(),
                table_name,
                record_id,
                operation,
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

    async def get_pending_sync_items(self, limit: int = 50) -> list[dict]:
        cursor = await self.db.execute(
            """SELECT * FROM sync_queue
               WHERE retry_count < max_retries
               ORDER BY created_at ASC LIMIT ?""",
            (limit,),
        )
        rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    async def remove_sync_item(self, item_id: str):
        await self.db.execute("DELETE FROM sync_queue WHERE id = ?", (item_id,))
        await self.db.commit()

    async def increment_sync_retry(self, item_id: str, error_message: str):
        await self.db.execute(
            "UPDATE sync_queue SET retry_count = retry_count + 1, error_message = ? WHERE id = ?",
            (error_message, item_id),
        )
        await self.db.commit()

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
                    "name": "General Assistant",
                    "prompt": "You are a helpful, concise assistant.",
                    "is_default": True,
                },
                {
                    "name": "Code Review",
                    "prompt": "You are a code reviewer. Analyze code for bugs, performance issues, and best practices.",
                    "is_default": False,
                },
                {
                    "name": "Creative Writer",
                    "prompt": "You are a creative writing assistant. Help with stories, poems, and creative content.",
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
