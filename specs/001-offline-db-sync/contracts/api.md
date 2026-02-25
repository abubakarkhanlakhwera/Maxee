# API Contracts: Backend REST API

**Date**: 2026-02-23 (updated)
**Feature**: 001-offline-db-sync
**Base URL**: `http://localhost:8000`

## Authentication (FR-018, FR-023, FR-025)

**All data endpoints require authentication.** Every request to `/api/*` (except `/api/auth/*`) MUST include:

```
Authorization: Bearer <supabase_access_token>
```

The backend validates the JWT locally using the `SUPABASE_JWT_SECRET` environment variable (see Research R9). The `user_id` is extracted from the token's `sub` claim and used to scope all database queries.

**Offline behavior**: When Supabase is unreachable, the backend accepts JWTs that pass signature verification even if expired (grace mode). The cached `user_id` from the token is used for data scoping.

**Unauthenticated routes**: `GET /`, `GET /health`, `POST /api/auth/*`

### Auth Error Responses

```json
// 401 Unauthorized — missing, invalid, or expired token
{
  "detail": "Token expired",
  "error_code": "AUTH_ERROR",
  "status_code": 401
}

// 403 Forbidden — valid token but insufficient permissions
{
  "detail": "Access denied",
  "error_code": "AUTH_ERROR",
  "status_code": 403
}
```

---

## Endpoints

### Health & System

#### `GET /`
Root endpoint — returns app info.

**Auth**: None

**Response** `200 OK`:
```json
{
  "name": "IMAx Backend",
  "version": "0.1.0",
  "status": "running",
  "docs": "/docs"
}
```

#### `GET /health`
Returns backend health status including local DB, Supabase connectivity, and sync queue depth.

**Auth**: None

**Response** `200 OK`:
```json
{
  "status": "ok",
  "sqlite": { "connected": true, "path": "/path/to/imax.db", "size_bytes": 102400 },
  "supabase": { "configured": true, "connected": true, "url": "https://xxx.supabase.co" },
  "sync": { "queue_depth": 3, "last_sync_at": "2026-02-23T10:00:00Z", "enabled": true }
}
```

---

### Auth (FR-018, FR-025)

#### `POST /api/auth/login`
Authenticate with email/password via Supabase Auth.

**Auth**: None

**Request body**:
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```

**Response** `200 OK`:
```json
{
  "userId": "uuid",
  "email": "user@example.com",
  "accessToken": "eyJ...",
  "refreshToken": "...",
  "expiresAt": 1708700000
}
```

**Response** `401 Unauthorized`:
```json
{ "detail": "Invalid login credentials" }
```

#### `POST /api/auth/signup`
Create a new account via Supabase Auth.

**Auth**: None

**Request body**: Same as login.

**Response** `201 Created`: Same shape as login. Session may be null if email confirmation is required.

#### `POST /api/auth/google`
Get Google OAuth redirect URL.

**Auth**: None

**Request body**:
```json
{
  "redirect_to": "http://localhost:1420/auth/callback"
}
```

**Response** `200 OK`:
```json
{
  "url": "https://xxx.supabase.co/auth/v1/authorize?provider=google&redirect_to=..."
}
```

#### `POST /api/auth/refresh`
Refresh an expired access token.

**Auth**: None

**Request body**:
```json
{ "refresh_token": "..." }
```

**Response** `200 OK`:
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "...",
  "expiresAt": 1708703600
}
```

#### `POST /api/auth/logout`
Clear the current auth session.

**Auth**: None (server is stateless)

**Response** `200 OK`:
```json
{ "status": "logged_out" }
```

---

### Conversations

**Auth**: Required (all endpoints)

#### `GET /api/conversations`
List all active conversations for the authenticated user (excludes soft-deleted).

**Query params**: `?pinned=true`, `?archived=true`, `?search=term`, `?limit=50&offset=0`

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "title": "Chat about Python",
    "provider_key": "openai",
    "model": "gpt-4o",
    "message_count": 12,
    "total_input_tokens": 4500,
    "total_output_tokens": 3200,
    "total_cost_usd": 0.023,
    "pinned": false,
    "archived": false,
    "sync_status": "synced",
    "created_at": "2026-02-23T10:00:00Z",
    "updated_at": "2026-02-23T10:05:00Z"
  }
]
```

#### `POST /api/conversations`
Create a new conversation.

**Request body**:
```json
{
  "title": "New Chat",
  "provider_key": "openai",
  "model": "gpt-4o",
  "system_prompt_id": "uuid-or-null"
}
```

Note: `user_id` is injected from the auth token — not sent in the request body.

**Response** `201 Created`:
```json
{
  "id": "new-uuid",
  "user_id": "uuid",
  "title": "New Chat",
  "message_count": 0,
  "sync_status": "local_only",
  "created_at": "2026-02-23T10:00:00Z"
}
```

#### `GET /api/conversations/{id}`
Get a single conversation by ID. Returns 404 if not owned by the authenticated user.

**Response** `200 OK`: Full conversation object.
**Response** `404 Not Found`: `{ "detail": "Conversation not found" }`

#### `PATCH /api/conversations/{id}`
Update conversation fields (title, pinned, archived).

**Request body**:
```json
{ "title": "Renamed Chat", "pinned": true }
```

**Response** `200 OK`: Updated conversation object.

#### `DELETE /api/conversations/{id}`
Soft-delete a conversation (sets `deleted_at`).

**Response** `200 OK`:
```json
{ "id": "uuid", "deleted_at": "2026-02-23T10:00:00Z" }
```

#### `DELETE /api/conversations`
Soft-delete all conversations for the authenticated user.

**Response** `200 OK`:
```json
{ "deleted_count": 15 }
```

#### `GET /api/conversations/{id}/messages`
Get all messages for a conversation.

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "role": "user",
    "content": "Hello",
    "input_tokens": null,
    "output_tokens": null,
    "cost_usd": null,
    "created_at": "2026-02-23T10:00:00Z"
  },
  {
    "id": "uuid",
    "user_id": "uuid",
    "role": "assistant",
    "content": "Hi there!",
    "input_tokens": 5,
    "output_tokens": 12,
    "cost_usd": 0.0001,
    "model_used": "gpt-4o",
    "provider_key": "openai",
    "latency_ms": 450,
    "created_at": "2026-02-23T10:00:01Z"
  }
]
```

#### `POST /api/conversations/{id}/export`
Export conversation as markdown.

**Response** `200 OK` `Content-Type: text/markdown`:
```markdown
# Chat about Python
**Provider**: openai | **Model**: gpt-4o | **Date**: 2026-02-23

---

**User**: Hello
**Assistant**: Hi there!
```

---

### Chat Completions (SSE)

**Auth**: Required

#### `POST /api/chat/completions`
Stream a chat completion via Server-Sent Events.

**Request body**:
```json
{
  "messages": [
    { "role": "system", "content": "You are helpful." },
    { "role": "user", "content": "Hello" }
  ],
  "provider_key": "openai",
  "model": "gpt-4o",
  "api_key": "sk-...",
  "conversation_id": "uuid-or-null",
  "system_prompt": "You are helpful.",
  "response_length": "auto",
  "language": "English",
  "temperature": 0.7,
  "max_tokens": null,
  "stream": true
}
```

Note: `user_id` injected from auth token. The `api_key` field is the provider's API key (not the auth token).

**Response** `200 OK` `Content-Type: text/event-stream`:
```
event: metadata
data: {"conversation_id": "uuid"}

event: content
data: {"content": "Hi"}

event: content
data: {"content": " there!"}

event: done
data: {"input_tokens": 5, "output_tokens": 12, "cost_usd": 0.0001, "latency_ms": 450, "model": "gpt-4o", "provider": "openai", "conversation_id": "uuid", "message_id": "uuid"}

event: error
data: {"error": "Provider returned 429: Rate limited"}
```

---

### Cost Logs (FR-005, FR-006, FR-007, FR-008)

**Auth**: Required (all endpoints)

#### `GET /api/logs/costs`
Get cost log entries for the authenticated user with optional filters.

**Query params**: `?provider_key=openai`, `?model=gpt-4o`, `?from=2026-02-01`, `?to=2026-02-28`, `?limit=100&offset=0`

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "conversation_id": "uuid",
    "provider_key": "openai",
    "model": "gpt-4o",
    "input_tokens": 100,
    "output_tokens": 50,
    "cost_usd": 0.001,
    "latency_ms": 320,
    "success": true,
    "sync_status": "synced",
    "created_at": "2026-02-23T10:00:00Z"
  }
]
```

#### `GET /api/logs/summary`
Get aggregated cost summary for the authenticated user.

**Query params**: `?period=today|week|month|all`

**Response** `200 OK`:
```json
{
  "period": "today",
  "total_cost_usd": 0.45,
  "total_requests": 23,
  "total_input_tokens": 12000,
  "total_output_tokens": 8500,
  "avg_latency_ms": 380
}
```

#### `GET /api/logs/daily`
Get daily cost breakdown for charts.

**Query params**: `?days=30`

**Response** `200 OK`:
```json
[
  { "date": "2026-02-22", "cost_usd": 0.12, "requests": 5 },
  { "date": "2026-02-23", "cost_usd": 0.45, "requests": 23 }
]
```

#### `GET /api/logs/models`
Get per-model usage breakdown.

**Response** `200 OK`:
```json
[
  { "model": "gpt-4o", "provider": "openai", "requests": 15, "cost_usd": 0.30, "total_tokens": 12000 },
  { "model": "claude-3.5-sonnet", "provider": "anthropic", "requests": 8, "cost_usd": 0.15, "total_tokens": 5000 }
]
```

---

### System Prompts

**Auth**: Required (all endpoints)

#### `GET /api/system-prompts`
List all system prompts for the authenticated user.

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "name": "General Assistant",
    "prompt": "You are a helpful, concise assistant.",
    "is_default": true,
    "usage_count": 42,
    "sync_status": "synced",
    "created_at": "2026-02-23T10:00:00Z",
    "updated_at": "2026-02-23T10:00:00Z"
  }
]
```

#### `POST /api/system-prompts`
Create a new system prompt.

**Request body**: `{ "name": "Reviewer", "prompt": "You are a code reviewer.", "is_default": false }`

**Response** `201 Created`: Full system prompt object.

#### `PATCH /api/system-prompts/{id}`
Update a system prompt.

**Request body**: `{ "name": "Updated Name", "prompt": "Updated prompt text." }`

**Response** `200 OK`: Updated system prompt object.

#### `DELETE /api/system-prompts/{id}`
Delete a system prompt.

**Response** `200 OK`: `{ "id": "uuid", "deleted": true }`

---

### Providers (FR-013, FR-022)

**Auth**: Required (all endpoints)

#### `GET /api/providers`
List configured providers for the authenticated user.

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "user_id": "uuid",
    "provider_key": "openai",
    "display_name": "OpenAI",
    "provider_type": "builtin",
    "model": "gpt-4o",
    "has_api_key": true,
    "is_active": true,
    "supports_streaming": true,
    "supports_images": true,
    "sync_status": "synced",
    "created_at": "2026-02-23T10:00:00Z"
  }
]
```

#### `POST /api/providers`
Add/update a provider config.

**Request body**:
```json
{
  "provider_key": "openai",
  "display_name": "OpenAI",
  "provider_type": "builtin",
  "api_key": "sk-...",
  "model": "gpt-4o"
}
```

**Response** `201 Created`: Full provider config object (with `has_api_key: true`, never returns raw key).

#### `PATCH /api/providers/{id}`
Update provider config fields.

**Request body**:
```json
{
  "model": "gpt-4o-mini",
  "api_key": "sk-new-key..."
}
```

**Response** `200 OK`: Updated provider config object.

#### `DELETE /api/providers/{id}`
Remove a provider config.

**Response** `200 OK`: `{ "id": "uuid", "deleted": true }`

#### `GET /api/providers/available`
List all available provider types with their models (from pricing table).

**Response** `200 OK`:
```json
[
  {
    "provider_key": "openai",
    "models": [
      { "name": "gpt-4o", "input_price": 2.50, "output_price": 10.00 },
      { "name": "gpt-4o-mini", "input_price": 0.15, "output_price": 0.60 }
    ]
  }
]
```

#### `POST /api/providers/verify` (FR-022)
Verify a provider's API key by sending a minimal test request.

**Request body**:
```json
{
  "provider_key": "openai",
  "api_key": "sk-...",
  "model": "gpt-4o",
  "base_url": null
}
```

**Response** `200 OK` (success):
```json
{
  "success": true,
  "provider_key": "openai",
  "model": "gpt-4o",
  "latency_ms": 342,
  "error": null
}
```

**Response** `200 OK` (failure — not 4xx, so frontend can show inline error):
```json
{
  "success": false,
  "provider_key": "openai",
  "model": "gpt-4o",
  "latency_ms": null,
  "error": "Invalid API key (401 Unauthorized)"
}
```

Note: The frontend displays this result inline next to the API key field (FR-022):
- Success: green checkmark icon + "Verified (342ms)"
- Failure: red error icon + error message

---

### Settings

**Auth**: Required (all endpoints)

#### `GET /api/settings`
Get current user settings.

**Response** `200 OK`:
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "theme": "dark",
  "preferred_model": "gpt-4o",
  "language": "English",
  "response_length": "auto",
  "auto_scroll": true,
  "overlay_opacity": 0.95,
  "overlay_width": 600,
  "autostart": false,
  "always_on_top": true,
  "app_icon_visible": true,
  "backend_url": "http://localhost:8000",
  "selected_provider_key": "openai",
  "selected_model": "gpt-4o",
  "supabase_url": "https://xxx.supabase.co",
  "supabase_anon_key": "eyJ...",
  "supabase_sync_enabled": true,
  "supabase_sync_interval_sec": 30,
  "sync_status": "synced"
}
```

#### `PATCH /api/settings`
Update user settings (partial update).

**Request body** (any subset of fields):
```json
{
  "theme": "light",
  "supabase_sync_enabled": true
}
```

**Response** `200 OK`: Full updated settings object.

---

### Sync (Cloud Sync Management)

**Auth**: Required (all endpoints)

#### `POST /api/sync/test-connection`
Test Supabase connection with provided credentials.

**Request body**:
```json
{
  "supabase_url": "https://xxx.supabase.co",
  "supabase_anon_key": "eyJ..."
}
```

**Response** `200 OK`:
```json
{ "connected": true, "project_ref": "xxx", "tables_found": 7 }
```

**Response** `200 OK` (failure):
```json
{ "connected": false, "error": "Invalid API key" }
```

#### `POST /api/sync/trigger`
Manually trigger a sync cycle (push + pull).

**Response** `200 OK`:
```json
{
  "pushed": 5,
  "pulled": 3,
  "conflicts": 0,
  "errors": [],
  "duration_ms": 1200
}
```

#### `GET /api/sync/status`
Get current sync status.

**Response** `200 OK`:
```json
{
  "enabled": true,
  "last_sync_at": "2026-02-23T10:00:00Z",
  "queue_depth": 3,
  "pending_tables": { "conversations": 1, "messages": 2 },
  "next_sync_at": "2026-02-23T10:00:30Z"
}
```

---

## Frontend Routes (Tauri Window URLs)

| Path | Window | Guard | Component |
|------|--------|-------|-----------|
| `/auth` | Dashboard | GuestOnly | Login/Signup page |
| `/auth/callback` | Dashboard | None | Google OAuth callback handler |
| `/overlay` | Overlay | RequireAuth | Floating chat window (FR-021: persists state) |
| `/dashboard` | Dashboard | RequireAuth | Main dashboard with analytics |
| `/chats` | Dashboard | RequireAuth | Conversation list |
| `/chats/view/:id` | Dashboard | RequireAuth | View single conversation |
| `/system-prompts` | Dashboard | RequireAuth | System prompt management |
| `/settings` | Dashboard | RequireAuth | Settings (providers, sync, preferences) |
| `/shortcuts` | Dashboard | RequireAuth | Keyboard shortcut config |
| `/responses` | Dashboard | RequireAuth | Response settings |
| `/cost-analytics` | Dashboard | RequireAuth | Cost analytics page |
| `/dev-space` | Dashboard | RequireAuth | Developer tools |

### Tauri Commands (Rust → Frontend)

| Command | Parameters | Description |
|---------|-----------|-------------|
| `open_overlay` | none | Show or create the floating overlay window (FR-021) |
| `close_overlay` | none | Hide the overlay window (preserves state) |
| `set_always_on_top` | `enabled: bool` | Toggle always-on-top for current window |
| `set_app_icon_visibility` | `visible: bool` | Toggle app icon visibility (stub) |
| `update_shortcuts` | `config: str` | Update global shortcuts (stub) |
| `exit_app` | none | Quit the application |

---

## Error Format

All errors follow this format:
```json
{
  "detail": "Human-readable error message",
  "error_code": "CONVERSATION_NOT_FOUND",
  "status_code": 404
}
```

Common error codes:
- `NOT_FOUND` — Resource doesn't exist, is soft-deleted, or not owned by user
- `VALIDATION_ERROR` — Invalid request body
- `PROVIDER_ERROR` — AI provider returned an error
- `SUPABASE_ERROR` — Supabase connection/query failed
- `SYNC_ERROR` — Sync operation failed
- `AUTH_ERROR` — Missing, invalid, or expired authentication token
- `RATE_LIMIT` — Provider rate limit exceeded
