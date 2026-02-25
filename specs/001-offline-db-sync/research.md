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

## R9: FastAPI JWT Auth Middleware for Backend Routes

**Decision**: Add a `get_current_user` dependency using FastAPI's `OAuth2PasswordBearer` + Supabase JWT verification. All data routes (conversations, messages, system prompts, providers, logs, settings, sync) inject this dependency via `Depends(get_current_user)`. Auth routes (`/api/auth/*`) remain unprotected.

**Rationale**:
- FR-018/FR-023 mandate auth gating — currently no backend route validates JWT tokens.
- FastAPI's `Depends()` pattern is the canonical approach (from FastAPI docs: `OAuth2PasswordBearer` extracts token from `Authorization: Bearer <token>` header).
- Supabase JWT verification uses the project's JWT secret (available in Supabase dashboard) or the Supabase Python SDK's `client.auth.get_user(token)` method.
- The dependency returns a `dict` with `user_id`, `email` — routers pass `user_id` to `DatabaseService` for scoped queries.
- Offline fallback: When Supabase is unreachable, the backend accepts tokens that were previously validated (cached user context). The token's `sub` claim contains the Supabase UID.

**Alternatives considered**:
- Manual header extraction in each router — too repetitive, violates DRY.
- Middleware (Starlette `BaseHTTPMiddleware`) — less granular, can't exclude auth routes easily.
- `Security()` with scopes — over-engineered for IMAx's flat permission model (Constitution VII).

**Implementation pattern** (from Context7 + FastAPI docs):
```python
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
import jwt

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    try:
        # Option A: Verify JWT locally using Supabase JWT secret
        payload = jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"],
                             audience="authenticated")
        return {"user_id": payload["sub"], "email": payload.get("email", "")}
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Usage in router:
@router.get("/api/conversations")
async def list_conversations(user: dict = Depends(get_current_user)):
    return await db.get_conversations(user_id=user["user_id"])
```

**New env var needed**: `SUPABASE_JWT_SECRET` — obtained from Supabase Dashboard → Settings → API → JWT Secret. This avoids network calls to Supabase for every request (offline-compatible).

## R10: "Session" → "Overlay" Terminology Rename

**Decision**: Rename all references to "session" (when meaning the floating chat window) to "overlay" across the entire codebase. "Session" is reserved exclusively for auth state.

**Rationale**:
- Spec Clarification Q9 explicitly mandates this rename.
- Ambiguity between auth sessions and the floating window caused confusion in FR-023.
- 22+ occurrences identified across Rust, JSON, TypeScript, and React files.

**Rename audit** (from codebase scan):

| File | Current | New |
|------|---------|-----|
| `lib.rs` | `open_session`, `close_session`, `create_session_window`, `show_session_window` | `open_overlay`, `close_overlay`, `create_overlay_window`, `show_overlay_window` |
| `lib.rs` | window label `"session"` | `"overlay"` |
| `lib.rs` | URL path `"/session"` | `"/overlay"` |
| `tauri.conf.json` | (no session window — created dynamically) | N/A |
| `capabilities/default.json` | `"session"` in window labels | `"overlay"` |
| `routes/index.tsx` | `path: "/session"` | `path: "/overlay"` |
| `App.tsx` or overlay component | Any "session" references | "overlay" |
| `Sidebar.tsx` | "Start Session" button text | "Start Overlay" |
| `pages/dashboard/index.tsx` | "Start Session" button | "Start Overlay" |
| Frontend hooks | `useWindow` — `open_session`/`close_session` invoke calls | `open_overlay`/`close_overlay` |

**Risk**: Breaking change for any external references to the `/session` URL or `open_session` command. Since IMAx has no external consumers (desktop app, no public API), risk is zero.

## R11: Structured JSON File Logging

**Decision**: Use Python's stdlib `logging` module with `logging.handlers.RotatingFileHandler` and a custom JSON formatter. Log files are written to the application data directory (same directory as `imax.db`). Configuration: 10 MB max per file, 5 file retention.

**Rationale**:
- FR-024 requires structured JSON logs with level, ISO-8601 timestamp, module, and message.
- Python's `logging` module is battle-tested and has built-in `RotatingFileHandler`.
- JSON format enables structured querying (e.g., `jq`) for debugging.
- No external dependency needed — just a custom `Formatter` subclass.

**Alternatives considered**:
- `structlog` — adds a dependency for minimal gain (Constitution VII).
- `loguru` — popular but adds a dependency; stdlib is sufficient.
- Console-only logging — doesn't persist for post-mortem debugging.
- ELK/Loki stack — massively over-engineered for a desktop app.

**Implementation pattern**:
```python
import logging
import logging.handlers
import json
from datetime import datetime, timezone

class JSONFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        log_entry = {
            "level": record.levelname,
            "timestamp": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
            "module": record.module,
            "message": record.getMessage(),
        }
        if record.exc_info and record.exc_info[0]:
            log_entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(log_entry)

def setup_logging(log_dir: str, level: int = logging.INFO):
    log_path = os.path.join(log_dir, "imax.log")
    handler = logging.handlers.RotatingFileHandler(
        log_path, maxBytes=10 * 1024 * 1024, backupCount=5
    )
    handler.setFormatter(JSONFormatter())
    
    root = logging.getLogger()
    root.setLevel(level)
    root.addHandler(handler)
```

**Log file location**: Same directory as `settings.sqlite_path` parent, or a dedicated `logs/` subdirectory.

## R12: Provider Verification Inline UI

**Decision**: After the user clicks "Verify" on a provider's API key, display a persistent inline status indicator next to the key field. Green checkmark + latency (ms) on success, red error icon + message on failure. No modal or separate page.

**Rationale**:
- FR-022 specifies inline status, not modal/toast.
- The `verifyProvider` API endpoint already exists in `api.ts` — it calls `POST /api/providers/verify` and returns `{ success, latency_ms, error }`.
- Pluely has no provider verification UI — this is an IMAx addition.
- The inline pattern keeps the settings page clean and provides immediate feedback.

**Alternatives considered**:
- Toast notification — disappears, user can't see persistent status.
- Separate verification page — over-engineered, breaks flow.
- Modal dialog — interrupts workflow unnecessarily.

**UI component design**:
```tsx
// Inline status indicator next to API key field
{verificationStatus === 'success' && (
  <span className="flex items-center gap-1 text-green-500 text-sm">
    <CheckCircle2 className="h-4 w-4" />
    Verified ({latencyMs}ms)
  </span>
)}
{verificationStatus === 'error' && (
  <span className="flex items-center gap-1 text-red-500 text-sm">
    <XCircle className="h-4 w-4" />
    {errorMessage}
  </span>
)}
```

**Backend endpoint** (already exists): `POST /api/providers/verify` — sends a minimal test request to the provider and returns success/failure with latency.

## R13: Overlay State Persistence

**Decision**: The overlay window preserves its active conversation when hidden via `close_overlay`. When the user reopens the overlay, the same conversation is restored with full message history and scroll position. State is maintained in React context (in-memory), not persisted to localStorage or SQLite.

**Rationale**:
- FR-021 requires overlay state persistence across hide/show cycles.
- Pluely uses the same pattern: `on_window_event` intercepts close → calls `.hide()` instead of destroying. The React component tree is preserved in memory.
- Since the Tauri window is hidden (not destroyed), React state survives naturally — no explicit persistence needed.
- If the app is fully quit and restarted, the overlay starts fresh (no conversation). This is acceptable per FR-021 ("across open/close cycles" ≠ "across app restarts").

**Alternatives considered**:
- Persist overlay conversation ID to localStorage + restore on mount — adds complexity for minimal benefit. The hide/show pattern naturally preserves state.
- Persist to SQLite — over-engineered, the overlay is ephemeral UI state.

**Implementation**:
1. The Tauri `CloseRequested` event handler already calls `.hide()` instead of destroying (implemented in `lib.rs`).
2. The React component tree in the overlay window survives hide/show because the WebView is not destroyed.
3. Scroll position is preserved by the browser's scroll state (WebView retains DOM).
4. **Only fix needed**: Ensure the `/overlay` route (currently `/session`) has the same `RequireAuth` guard as dashboard routes, so the auth context is available.

## R14: Local Auth Fallback / Cached Session

**Decision**: After successful Supabase Auth login, the frontend caches the full session (access token, refresh token, user ID, email, expiry) in `localStorage` under key `imax_auth_session`. When Supabase is unreachable on app launch, the cached session is used to identify the user and grant access. The backend validates tokens locally using the Supabase JWT secret (no network call needed).

**Rationale**:
- FR-025 mandates local auth fallback for offline operation after initial sign-in.
- The `auth.context.tsx` already persists sessions to `localStorage` and restores on mount — this pattern is 90% implemented.
- The backend needs to validate JWTs locally (using `SUPABASE_JWT_SECRET`) rather than calling Supabase's `auth.get_user()` (which requires network).
- Token expiry: Supabase JWTs default to 1 hour. When expired + offline, the app should still grant access using the cached user identity (token `sub` claim). The backend can accept expired tokens in offline mode with a grace period, or the frontend can pass user context as a header.

**Alternatives considered**:
- Refresh token rotation on interval — adds complexity; the current "refresh on page load" approach in `auth.context.tsx` is sufficient.
- Store session in SQLite via backend — adds a round-trip; localStorage is simpler and faster.
- Encrypted session storage (Tauri keychain plugin) — more secure but adds Tauri dependency for auth; localStorage suffices for v1.

**Implementation flow**:
1. **Login success** → `auth.context.tsx` persists `{ userId, email, accessToken, refreshToken, expiresAt }` to `localStorage`
2. **App launch** → Read from `localStorage`. If `expiresAt < now`, attempt silent refresh via `/api/auth/refresh`. If refresh fails (offline), use cached identity anyway.
3. **API calls** → `api.ts` reads `accessToken` from `localStorage` and sets `Authorization: Bearer <token>` header on all requests.
4. **Backend validation** → `get_current_user()` validates JWT locally (R9). If token is expired but `SUPABASE_JWT_SECRET` verification passes, accept with warning log. If Supabase is reachable, attempt silent refresh server-side.
5. **Logout** → Clear `localStorage`, redirect to `/auth`.

**Frontend changes needed**:
- `api.ts`: Add `Authorization` header to `ApiClient` (read from `localStorage`)
- `auth.context.tsx`: Already implemented — just needs the "accept expired token offline" logic
- `routes/index.tsx`: Add `RequireAuth` to `/overlay` route
