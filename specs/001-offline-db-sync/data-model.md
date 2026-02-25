# Data Model: Hybrid Offline-First Storage with Supabase Cloud Sync

**Date**: 2026-02-23  
**Feature**: 001-offline-db-sync

## Overview

Two parallel schemas exist: **SQLite** (local, primary) and **Supabase PostgreSQL** (cloud, optional sync target). Both share identical table structures with minor differences noted below. The `sync_queue` table exists only in SQLite.

### Auth-Scoped Data Access (FR-023)

All tables include a `user_id` column (NOT NULL) populated from the authenticated Supabase Auth session. Since authentication is mandatory before any functionality (FR-023), every record is always associated with a user. All backend queries MUST scope by `user_id` to enforce multi-tenant isolation. In Supabase, RLS policies enforce this at the database level via `auth.uid() = user_id`.

### Overlay State (FR-021)

The overlay window's active conversation is NOT persisted in the data model. It is maintained in React component state (in-memory) and survives hide/show cycles because the Tauri WebView is hidden rather than destroyed. On full app restart, the overlay starts with no active conversation.

## Entity Definitions

### conversations

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | Populated from authenticated Supabase Auth session (FR-023). Never NULL — auth is mandatory. |
| title | TEXT | NO | 'New Conversation' | |
| provider_key | TEXT | YES | NULL | e.g., 'openai', 'anthropic' |
| model | TEXT | YES | NULL | e.g., 'gpt-4o', 'claude-3.5-sonnet' |
| system_prompt_id | UUID | YES | NULL | FK → system_prompts.id |
| message_count | INTEGER | NO | 0 | Auto-updated on message insert |
| total_input_tokens | BIGINT | NO | 0 | Auto-updated on message insert |
| total_output_tokens | BIGINT | NO | 0 | Auto-updated on message insert |
| total_cost_usd | FLOAT | NO | 0.0 | Auto-updated on message insert |
| pinned | BOOLEAN | NO | false | |
| archived | BOOLEAN | NO | false | |
| deleted_at | TIMESTAMPTZ | YES | NULL | Soft-delete; NULL = active |
| sync_status | TEXT | NO | 'local_only' | 'local_only' / 'synced' / 'pending' |
| created_at | TIMESTAMPTZ | NO | now() | |
| updated_at | TIMESTAMPTZ | NO | now() | Auto-updated on any modification |

**Relationships**: Has many `messages`, has many `cost_logs`, belongs to `system_prompts` (optional).

**Validation rules**:
- `title` must be non-empty (max 500 chars)
- `sync_status` must be one of: `local_only`, `synced`, `pending`
- `deleted_at` when set, record is hidden from all queries

**State transitions**:
- Created → `sync_status = local_only`
- After successful Supabase sync → `sync_status = synced`
- Any local edit after sync → `sync_status = pending`
- After successful re-sync → `sync_status = synced`
- Delete → `deleted_at = now()`, `sync_status = pending`

---

### messages

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| conversation_id | UUID | NO | — | FK → conversations.id |
| role | TEXT | NO | — | 'user', 'assistant', 'system' |
| content | TEXT | NO | '' | Message body (markdown) |
| attached_files | JSONB/TEXT | YES | '[]' | Array of {id, name, type, base64, size} |
| input_tokens | INTEGER | YES | NULL | Populated for assistant messages |
| output_tokens | INTEGER | YES | NULL | Populated for assistant messages |
| cost_usd | FLOAT | YES | NULL | Calculated per-message cost |
| model_used | TEXT | YES | NULL | Actual model used for response |
| provider_key | TEXT | YES | NULL | Provider that generated response |
| latency_ms | INTEGER | YES | NULL | Time to complete the response |
| finish_reason | TEXT | YES | NULL | 'stop', 'length', etc. |
| deleted_at | TIMESTAMPTZ | YES | NULL | Soft-delete |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |

**Relationships**: Belongs to `conversations`.

**Validation rules**:
- `role` must be one of: `user`, `assistant`, `system`
- `conversation_id` must reference an existing conversation
- Messages are append-only in normal flow (no editing)

---

### system_prompts

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| name | TEXT | NO | — | Display name |
| prompt | TEXT | NO | — | Prompt text content |
| is_default | BOOLEAN | NO | false | One default prompt per user |
| usage_count | INTEGER | NO | 0 | Tracks how often used |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |
| updated_at | TIMESTAMPTZ | NO | now() | |

**Validation rules**:
- `name` must be non-empty, unique per user
- `prompt` must be non-empty
- At most one record should have `is_default = true` per user

**Seed data** (created on first run):
1. "General Assistant" (default) — "You are a helpful, concise assistant."
2. "Code Review" — "You are a code reviewer. Analyze code for bugs, performance issues, and best practices."
3. "Creative Writer" — "You are a creative writing assistant. Help with stories, poems, and creative content."

---

### provider_configs

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| provider_key | TEXT | NO | — | e.g., 'openai', 'custom_1' |
| display_name | TEXT | NO | — | Human-readable name |
| provider_type | TEXT | NO | 'builtin' | 'builtin' or 'custom' |
| curl_template | TEXT | YES | NULL | For custom providers |
| api_key_encrypted | TEXT | YES | NULL | Fernet-encrypted API key |
| model | TEXT | YES | NULL | Default model for this provider |
| base_url | TEXT | YES | NULL | Custom base URL |
| response_content_path | TEXT | NO | 'choices[0].message.content' | JSON path for response extraction |
| supports_streaming | BOOLEAN | NO | true | |
| supports_images | BOOLEAN | NO | false | |
| is_active | BOOLEAN | NO | true | |
| variables | JSONB/TEXT | YES | '{}' | Custom variables (MODEL, API_KEY, etc.) |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |
| updated_at | TIMESTAMPTZ | NO | now() | |

**Validation rules**:
- `provider_key` must be unique per user
- `api_key_encrypted` must be encrypted before storage
- `variables` is a JSON object with string keys and values

**Note**: `api_key_encrypted` is stored encrypted in SQLite and synced encrypted to Supabase. The encryption key is per-device (stored in backend `.env`). Cross-device key sharing requires the user to re-enter API keys on each device.

---

### cost_logs

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| session_id | UUID | YES | NULL | Backend session identifier |
| conversation_id | UUID | YES | NULL | FK → conversations.id |
| request_type | TEXT | NO | 'ai_completion' | |
| model | TEXT | NO | — | Model used |
| session_mode | TEXT | YES | NULL | Reserved |
| provider_key | TEXT | YES | NULL | Provider used |
| input_tokens | INTEGER | YES | NULL | |
| output_tokens | INTEGER | YES | NULL | |
| audio_duration_sec | FLOAT | YES | NULL | Reserved for future audio features |
| word_count | INTEGER | YES | NULL | |
| cost_usd | FLOAT | NO | 0.0 | Calculated cost in USD |
| latency_ms | INTEGER | NO | 0 | |
| success | BOOLEAN | NO | true | |
| error_message | TEXT | YES | NULL | |
| metadata | JSONB/TEXT | YES | '{}' | Additional context |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |

**Validation rules**:
- Cost logs are immutable — insert-only, no updates or deletes
- `cost_usd` ≥ 0
- `input_tokens` and `output_tokens` ≥ 0 when not NULL

---

### api_key_pool

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| provider_key | TEXT | NO | — | |
| api_key_encrypted | TEXT | NO | — | Fernet-encrypted |
| label | TEXT | YES | NULL | User-assigned label |
| is_active | BOOLEAN | NO | true | |
| last_used_at | TIMESTAMPTZ | YES | NULL | |
| total_requests | INTEGER | NO | 0 | |
| total_cost_usd | FLOAT | NO | 0.0 | |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |

---

### user_settings

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | gen_random_uuid() / uuid4() | PK |
| user_id | UUID | NO | — | From auth session (FR-023) |
| theme | TEXT | NO | 'dark' | |
| preferred_model | TEXT | YES | 'gpt-4o' | |
| language | TEXT | YES | 'English' | |
| response_length | TEXT | YES | 'auto' | |
| auto_scroll | BOOLEAN | NO | true | |
| overlay_opacity | FLOAT | YES | 0.95 | |
| overlay_width | INTEGER | YES | 600 | |
| autostart | BOOLEAN | NO | false | |
| always_on_top | BOOLEAN | NO | true | |
| app_icon_visible | BOOLEAN | NO | true | |
| backend_url | TEXT | YES | 'http://localhost:8000' | |
| selected_provider_key | TEXT | YES | NULL | |
| selected_model | TEXT | YES | NULL | |
| selected_system_prompt_id | UUID | YES | NULL | |
| supabase_url | TEXT | YES | NULL | User-configured Supabase URL |
| supabase_anon_key | TEXT | YES | NULL | User-configured anon key |
| supabase_sync_enabled | BOOLEAN | NO | false | |
| supabase_sync_interval_sec | INTEGER | NO | 30 | |
| sync_status | TEXT | NO | 'local_only' | |
| created_at | TIMESTAMPTZ | NO | now() | |
| updated_at | TIMESTAMPTZ | NO | now() | |

**Note**: `supabase_url`, `supabase_anon_key`, `supabase_sync_enabled`, and `supabase_sync_interval_sec` are new columns that control the cloud sync feature. These exist only in the local SQLite database (not synced to Supabase — that would be circular).

---

### sync_queue (SQLite only — NOT in Supabase)

| Column | Type | Nullable | Default | Notes |
|--------|------|----------|---------|-------|
| id | UUID | NO | uuid4() | PK |
| table_name | TEXT | NO | — | Target table |
| record_id | UUID | NO | — | PK of the changed record |
| operation | TEXT | NO | — | 'insert', 'update', 'delete' |
| payload | TEXT | YES | NULL | JSON-serialized record data |
| retry_count | INTEGER | NO | 0 | Incremented on failure |
| max_retries | INTEGER | NO | 5 | Give up after this many |
| error_message | TEXT | YES | NULL | Last error if retry failed |
| created_at | TIMESTAMPTZ | NO | now() | |

**Validation rules**:
- `operation` must be one of: `insert`, `update`, `delete`
- `table_name` must be one of the syncable tables
- When `retry_count >= max_retries`, the item is marked as failed and skipped

---

## Indexes

### SQLite Indexes
```sql
CREATE INDEX idx_conversations_user_id ON conversations(user_id);
CREATE INDEX idx_conversations_sync_status ON conversations(sync_status);
CREATE INDEX idx_conversations_deleted_at ON conversations(deleted_at);
CREATE INDEX idx_conversations_updated_at ON conversations(updated_at);

CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_user_id ON messages(user_id);
CREATE INDEX idx_messages_sync_status ON messages(sync_status);

CREATE INDEX idx_cost_logs_conversation_id ON cost_logs(conversation_id);
CREATE INDEX idx_cost_logs_user_id ON cost_logs(user_id);
CREATE INDEX idx_cost_logs_created_at ON cost_logs(created_at);
CREATE INDEX idx_cost_logs_provider_key ON cost_logs(provider_key);
CREATE INDEX idx_cost_logs_sync_status ON cost_logs(sync_status);

CREATE INDEX idx_system_prompts_user_id ON system_prompts(user_id);
CREATE INDEX idx_provider_configs_user_id ON provider_configs(user_id);
CREATE INDEX idx_api_key_pool_user_id ON api_key_pool(user_id);
CREATE INDEX idx_user_settings_user_id ON user_settings(user_id);

CREATE INDEX idx_sync_queue_retry ON sync_queue(retry_count, created_at);
```

## Diagram

```
┌─────────────────┐       ┌──────────────────┐
│  conversations   │──1:N──│    messages       │
│                 │       │                  │
│ id (PK, UUID)   │       │ id (PK, UUID)    │
│ user_id         │       │ user_id          │
│ title           │       │ conversation_id  │
│ provider_key    │       │ role             │
│ model           │       │ content          │
│ system_prompt_id│       │ attached_files   │
│ message_count   │       │ input_tokens     │
│ total_*         │       │ output_tokens    │
│ pinned          │       │ cost_usd         │
│ archived        │       │ model_used       │
│ deleted_at      │       │ latency_ms       │
│ sync_status     │       │ deleted_at       │
│ created_at      │       │ sync_status      │
│ updated_at      │       │ created_at       │
└────────┬────────┘       └──────────────────┘
         │
         │ 1:N
         ▼
┌─────────────────┐       ┌──────────────────┐
│   cost_logs      │       │  system_prompts   │
│                 │       │                  │
│ id (PK, UUID)   │       │ id (PK, UUID)    │
│ user_id         │       │ user_id          │
│ conversation_id │       │ name             │
│ model           │       │ prompt           │
│ provider_key    │       │ is_default       │
│ input_tokens    │       │ usage_count      │
│ cost_usd        │       │ sync_status      │
│ latency_ms      │       │ created_at       │
│ sync_status     │       │ updated_at       │
│ created_at      │       └──────────────────┘
└─────────────────┘

┌─────────────────┐       ┌──────────────────┐
│ provider_configs │       │  user_settings    │
│                 │       │                  │
│ id (PK, UUID)   │       │ id (PK, UUID)    │
│ user_id         │       │ user_id          │
│ provider_key    │       │ theme            │
│ display_name    │       │ supabase_url     │
│ api_key_encrypted│      │ supabase_anon_key│
│ model           │       │ sync_enabled     │
│ is_active       │       │ sync_interval    │
│ sync_status     │       │ sync_status      │
│ created_at      │       │ created_at       │
│ updated_at      │       │ updated_at       │
└─────────────────┘       └──────────────────┘

┌─────────────────┐       ┌──────────────────┐
│  api_key_pool    │       │   sync_queue      │
│                 │       │  (SQLite only)   │
│ id (PK, UUID)   │       │                  │
│ user_id         │       │ id (PK, UUID)    │
│ provider_key    │       │ table_name       │
│ api_key_encrypted│      │ record_id        │
│ is_active       │       │ operation        │
│ sync_status     │       │ payload          │
│ created_at      │       │ retry_count      │
└─────────────────┘       │ created_at       │
                          └──────────────────┘
```
