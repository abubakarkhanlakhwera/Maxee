# Research: Hybrid Offline-First Storage with Supabase Cloud Sync

**Date**: 2026-02-23  
**Feature**: 001-offline-db-sync

## R1: SQLite Async Driver for FastAPI Backend

**Decision**: Use `aiosqlite` (v0.20+) for async SQLite operations in the FastAPI backend.

**Rationale**:
- `aiosqlite` is the de-facto standard async SQLite bridge for Python's `asyncio` — wraps the stdlib `sqlite3` module.
- FastAPI's async request handlers work natively with `aiosqlite`'s `async with` context manager.
- Supports `row_factory = aiosqlite.Row` for dict-like access (matches Supabase SDK's response format).
- WAL mode recommended for concurrency: `PRAGMA journal_mode=WAL;` allows concurrent reads during writes.
- Singleton connection pattern: one persistent connection with WAL mode handles the backend's single-process concurrency needs.

**Alternatives considered**:
- `asqlite` (rapptz) — higher benchmark score but less widely adopted; risk of API instability.
- Raw `sqlite3` with `run_in_executor()` — extra boilerplate, no async context manager.
- SQLAlchemy async — over-engineered for this use case; violates Constitution VII (YAGNI).

**Best practices** (from Context7):
```python
async with aiosqlite.connect("imax.db") as db:
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA journal_mode=WAL;")
    await db.execute("PRAGMA foreign_keys=ON;")
    # CRUD operations...
    await db.commit()
```

## R2: Supabase Auth + Row-Level Security for Multi-User Isolation

**Decision**: Use Supabase Auth (email/password + magic link) with RLS policies keyed on `auth.uid()`. Backend validates JWT from Authorization header and passes user context to Supabase client.

**Rationale**:
- Supabase Auth is built-in — no additional services needed.
- RLS policies automatically filter data per-user without backend code changes.
- The backend already has `get_supabase_for_user(access_token)` (unused) — this function sets the session on the client, enabling RLS policies to kick in.
- Pattern: `create policy "..." on TABLE for all using ((select auth.uid()) = user_id);`

**Alternatives considered**:
- Custom JWT validation + manual WHERE clauses — more maintenance, error-prone, bypasses Supabase's built-in security.
- No auth (single-user) — rejected during clarification session; user chose multi-user with isolation.

**RLS pattern** (from Context7):
```sql
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can access own conversations"
  ON conversations FOR ALL
  USING ((select auth.uid()) = user_id);
```

## R3: Sync Architecture — Local-First with Background Polling

**Decision**: SQLite is the primary data store. All CRUD operations read/write SQLite first. A background sync task polls for pending changes and pushes/pulls to Supabase on a configurable interval (default 30s).

**Rationale**:
- Offline-first architecture ensures the app works without internet (FR-003).
- Polling is simpler than real-time subscriptions for v1 (Constitution VII — YAGNI).
- Sync queue table tracks pending local changes with operation type (insert/update/delete) and retry count.
- Last-write-wins conflict resolution via `updated_at` timestamp comparison.

**Alternatives considered**:
- Supabase Realtime subscriptions — adds complexity, requires persistent WebSocket, fragile on reconnection. Better for v2.
- CRDT-based sync — massively complex, no benefit for this data shape (mostly immutable messages and cost logs).
- Event sourcing — over-engineered for the scale (Constitution VII).

**Sync flow**:
1. CRUD → write to SQLite → enqueue in `sync_queue` (if Supabase configured)
2. Background task (every 30s): dequeue pending items → upsert to Supabase → mark `synced`
3. Pull: fetch records from Supabase with `updated_at > last_sync_at` → upsert into SQLite → mark `synced`
4. Conflict: compare `updated_at` → keep newer version (last-write-wins)

## R4: Soft-Delete Strategy

**Decision**: Add `deleted_at` (nullable timestamptz) column to `conversations` and `messages`. All SELECT queries filter `WHERE deleted_at IS NULL`. Deletes set `deleted_at = now()`.

**Rationale**:
- Enables safe cross-device sync — deletions propagate as data updates, not destructive operations.
- Data remains recoverable for debugging or undo features.
- Simple pattern: just a column + WHERE clause adjustment.

**Alternatives considered**:
- Hard-delete with tombstone table — more complex, requires separate table maintenance.
- Hard-delete only — breaks sync (deleted records would reappear from other devices).

## R5: Database Initialization and Schema Migration Strategy

**Decision**: On backend startup, check if SQLite database file exists. If not (or if empty), create all tables using `CREATE TABLE IF NOT EXISTS` statements. No formal migration framework for v1 — schema version tracked via a `schema_version` table.

**Rationale**:
- Simple and reliable for v1 where the schema is new.
- `CREATE TABLE IF NOT EXISTS` is idempotent — safe to run on every startup.
- Schema version table allows future migration scripts to check and apply incremental changes.
- Handles the edge case of corrupted/deleted database files (just recreates).

**Alternatives considered**:
- Alembic migrations — over-engineered for a new project with no existing data to migrate.
- Manual versioned SQL files — adds file management complexity without benefit for initial release.

## R6: shadcn/ui Component Integration

**Decision**: IMAx already uses Radix UI primitives from pluely. shadcn/ui provides pre-built components on top of Radix + Tailwind CSS v4, which aligns with the existing stack. Use `shadcn` CLI to add components as needed (they're copied into the project, not a dependency).

**Rationale**:
- Pluely already has many Radix primitives in `src/components/ui/`. shadcn/ui uses the same Radix primitives.
- shadcn components are "copy-paste" — no runtime dependency, just source files.
- Tailwind CSS v4 + Radix UI is the exact stack pluely uses.
- Configuration via `components.json` with `@/` path alias (already configured in IMAx).

**Setup** (from Context7):
```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "css": "src/global.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui"
  },
  "iconLibrary": "lucide"
}
```

## R7: Supabase Schema Migration for Multi-User + Sync Support

**Decision**: Create a new Supabase migration that adds `user_id`, `deleted_at`, and `sync_status` columns to all IMAx tables, enables RLS, and creates policies.

**Rationale**:
- Current Supabase schema has the right tables but lacks: `user_id` (all tables), `deleted_at` (conversations, messages), RLS policies.
- Migration should be additive (ALTER TABLE ADD COLUMN) rather than destructive (no data exists yet, but good practice).
- Existing columns are already correct (UUID PKs, timestamps, token/cost columns).

**Current schema gaps** (from `information_schema` query):
| Table | Missing Columns |
|-------|-----------------|
| conversations | `user_id`, `deleted_at` |
| messages | `user_id`, `deleted_at` |
| cost_logs | `user_id` |
| system_prompts | `user_id` |
| provider_configs | `user_id` |
| api_key_pool | `user_id` |
| user_settings | `user_id` |
| (new table) | `sync_queue` — does not exist in Supabase (local SQLite only) |

## R8: Backend Architecture Refactor Pattern

**Decision**: Introduce a `DatabaseService` abstraction that wraps both SQLite and Supabase operations. Each router calls `DatabaseService` methods instead of direct Supabase queries. The `DatabaseService` writes to SQLite first, then enqueues sync operations.

**Rationale**:
- Current routers call `get_supabase()` directly — this pattern must change to SQLite-first.
- A service layer avoids duplicating SQLite/Supabase logic across 6 routers.
- The service can be initialized with or without Supabase credentials, enabling offline-only mode.
- Not a full ORM — just a thin layer that runs raw SQL on SQLite and delegates to Supabase SDK for cloud ops.

**Alternatives considered**:
- Repository pattern with abstract base class — over-engineered for 7 tables (Constitution VII).
- Direct SQLite calls in each router — too much duplication, hard to maintain sync logic.

**Pattern**:
```python
class DatabaseService:
    def __init__(self, sqlite_path: str, supabase_url: str = None, supabase_key: str = None):
        self.sqlite_path = sqlite_path
        self.supabase = create_client(supabase_url, supabase_key) if supabase_url else None
    
    async def create_conversation(self, data: dict) -> dict:
        # 1. Insert into SQLite
        # 2. Enqueue sync if Supabase configured
        # 3. Return result
        ...
```
