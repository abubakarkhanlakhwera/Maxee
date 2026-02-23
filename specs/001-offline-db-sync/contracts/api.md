# API Contracts: Backend REST API

**Date**: 2026-02-23  
**Feature**: 001-offline-db-sync  
**Base URL**: `http://localhost:8000`

## Authentication

When Supabase is configured, requests to sync-related endpoints include:
```
Authorization: Bearer <supabase_access_token>
```

Local-only endpoints (chat, conversations, system prompts, providers, settings, logs) do NOT require authentication — they operate on the local SQLite database. Auth tokens are only used when the backend proxies sync operations to Supabase.

---

## Endpoints

### Health & System

#### `GET /health`
Returns backend health status including local DB, Supabase connectivity, and sync queue depth.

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

### Conversations

#### `GET /api/conversations`
List all active conversations (excludes soft-deleted).

**Query params**: `?pinned=true`, `?archived=true`, `?search=term`, `?limit=50&offset=0`

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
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

**Response** `201 Created`:
```json
{
  "id": "new-uuid",
  "title": "New Chat",
  "message_count": 0,
  "sync_status": "local_only",
  "created_at": "2026-02-23T10:00:00Z"
}
```

#### `GET /api/conversations/{id}`
Get a single conversation by ID.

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

#### `GET /api/conversations/{id}/messages`
Get all messages for a conversation.

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "role": "user",
    "content": "Hello",
    "input_tokens": null,
    "output_tokens": null,
    "cost_usd": null,
    "created_at": "2026-02-23T10:00:00Z"
  },
  {
    "id": "uuid",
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

#### `POST /api/chat/completions`
Stream a chat completion via Server-Sent Events.

**Request body**:
```json
{
  "messages": [
    { "role": "system", "content": "You are helpful." },
    { "role": "user", "content": "Hello" }
  ],
  "provider": "openai",
  "model": "gpt-4o",
  "api_key": "sk-...",
  "conversation_id": "uuid-or-null",
  "system_prompt_id": "uuid-or-null",
  "response_length": "auto",
  "language": "English",
  "attached_files": []
}
```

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

### Cost Logs

#### `GET /api/logs/costs`
Get cost log entries with optional filters.

**Query params**: `?provider_key=openai`, `?model=gpt-4o`, `?from=2026-02-01`, `?to=2026-02-28`, `?limit=100&offset=0`

**Response** `200 OK`:
```json
[
  {
    "id": "uuid",
    "conversation_id": "uuid",
    "provider_key": "openai",
    "model": "gpt-4o",
    "input_tokens": 100,
    "output_tokens": 50,
    "cost_usd": 0.001,
    "latency_ms": 320,
    "success": true,
    "created_at": "2026-02-23T10:00:00Z"
  }
]
```

#### `GET /api/logs/summary`
Get aggregated cost summary.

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

#### `GET /api/system-prompts`
List all system prompts.

#### `POST /api/system-prompts`
Create a new system prompt.

**Request body**: `{ "name": "Reviewer", "prompt": "You are a code reviewer.", "is_default": false }`

#### `PATCH /api/system-prompts/{id}`
Update a system prompt.

#### `DELETE /api/system-prompts/{id}`
Delete a system prompt.

---

### Providers

#### `GET /api/providers`
List configured providers.

#### `POST /api/providers`
Add/update a provider config.

#### `DELETE /api/providers/{id}`
Remove a provider config.

#### `GET /api/providers/available`
List all available provider types with their models (from pricing table).

---

### Settings

#### `GET /api/settings`
Get current user settings.

#### `PATCH /api/settings`
Update user settings.

**Request body** (partial):
```json
{
  "theme": "light",
  "supabase_url": "https://xxx.supabase.co",
  "supabase_anon_key": "eyJ...",
  "supabase_sync_enabled": true
}
```

---

### Sync (new endpoints)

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

**Response** `400 Bad Request`:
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

#### `POST /api/auth/login`
Authenticate with Supabase for multi-user sync.

**Request body**:
```json
{
  "email": "user@example.com",
  "password": "...",
  "supabase_url": "https://xxx.supabase.co",
  "supabase_anon_key": "eyJ..."
}
```

**Response** `200 OK`:
```json
{
  "user_id": "uuid",
  "email": "user@example.com",
  "access_token": "eyJ...",
  "refresh_token": "...",
  "expires_at": "2026-02-23T11:00:00Z"
}
```

#### `POST /api/auth/signup`
Create a new Supabase Auth account.

**Request body**: Same as login.

**Response** `201 Created`: Same as login response.

#### `POST /api/auth/refresh`
Refresh an expired access token.

**Request body**: `{ "refresh_token": "..." }`

**Response** `200 OK`: New access/refresh tokens.

#### `POST /api/auth/logout`
Clear the current auth session.

**Response** `200 OK`: `{ "status": "logged_out" }`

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
- `NOT_FOUND` — Resource doesn't exist or is soft-deleted
- `VALIDATION_ERROR` — Invalid request body
- `PROVIDER_ERROR` — AI provider returned an error
- `SUPABASE_ERROR` — Supabase connection/query failed
- `SYNC_ERROR` — Sync operation failed
- `AUTH_ERROR` — Invalid or expired authentication
