# Quickstart: IMAx Hybrid Offline-First Storage

**Date**: 2026-02-23 (updated)
**Feature**: 001-offline-db-sync

## Prerequisites

- **Node.js** 18+ and **npm** (for frontend)
- **Python** 3.11+ and **pip** (for backend)
- **Rust** toolchain (for Tauri)
- **Supabase** project — **required** for authentication (email/password + Google OAuth)

## 1. Clone & Install

```bash
cd IMAx

# Frontend
npm install

# Backend
cd backend
pip install -r requirements.txt
cd ..
```

## 2. Supabase Project Setup

IMAx requires a Supabase project for authentication (FR-018/FR-023). Create one at https://supabase.com (free tier is sufficient).

### 2a. Get credentials from Supabase Dashboard

From **Settings → API**, copy:
- **Project URL** → `SUPABASE_URL`
- **anon public key** → `SUPABASE_ANON_KEY`
- **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY`
- **JWT Secret** → `SUPABASE_JWT_SECRET`

### 2b. Enable Google OAuth (optional)

In **Authentication → Providers → Google**:
- Enable the provider
- Add your Google OAuth client ID and secret
- Set redirect URL to `http://localhost:1420/auth/callback`

### 2c. Apply database migrations

Run the migration SQL files in Supabase Dashboard → SQL Editor:
1. `backend/migrations/001_add_sync_columns.sql` — adds `user_id`, `deleted_at`, `sync_status` to all tables
2. `backend/migrations/002_enable_rls.sql` — enables Row-Level Security policies

## 3. Backend Setup

Create `backend/.env`:
```env
# Required — Authentication
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_JWT_SECRET=your-jwt-secret-here

# Required — Encryption
ENCRYPTION_KEY=your-fernet-key-here

# Optional — Cloud sync
SUPABASE_SYNC_ENABLED=false
SUPABASE_SYNC_INTERVAL_SEC=30

# Optional — Server-side provider keys (fallback if user doesn't provide their own)
# OPENAI_API_KEY=sk-...
# ANTHROPIC_API_KEY=sk-ant-...
```

Generate a Fernet encryption key:
```python
from cryptography.fernet import Fernet
print(Fernet.generate_key().decode())
```

Start the backend:
```bash
cd backend
uvicorn main:app --reload --port 8000
```

On first run, the backend automatically:
- Creates `imax.db` (SQLite) in the backend directory
- Creates all tables with `CREATE TABLE IF NOT EXISTS`
- Seeds 3 default system prompts
- Creates default user settings
- Sets up structured JSON logging to `imax.log` (rotating, 10 MB × 5 files)

## 4. Frontend Development

```bash
# Browser dev (no Tauri)
npm run dev

# Desktop dev (with Tauri)
npm run tauri dev
```

The frontend connects to the backend at `http://localhost:8000` by default.

## 5. Sign In (Required)

IMAx requires authentication before any functionality is accessible (FR-023).

1. Open IMAx → you'll see the **Login/Signup** page
2. **Sign up** with email/password or **Sign in with Google**
3. After successful authentication, you're redirected to the **Dashboard**
4. Your auth session is cached locally — you won't need to sign in again unless you log out (FR-025)

## 6. Configure AI Provider

1. Open IMAx → **Settings → Providers**
2. Select a provider (e.g., OpenAI)
3. Enter your API key
4. Click **Verify** — see inline green checkmark with latency or red error (FR-022)
5. Select a model
6. Start chatting via the **Overlay** (floating window) or conversation list

## 7. Enable Cloud Sync (Optional)

1. In IMAx → **Settings → Cloud Sync**:
   - Your Supabase URL is pre-configured from the backend
   - Click **Test Connection** to verify
   - Enable sync toggle
2. Data starts syncing automatically every 30 seconds
3. Use the same Supabase project on another device to see your data sync across

## 8. Verify It Works

### Health check
```bash
curl http://localhost:8000/health
# Expected: sqlite.connected = true, supabase.configured = true
```

### Login
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}'
# Returns: accessToken, refreshToken, userId
```

### Authenticated API call
```bash
TOKEN="eyJ..."  # from login response

curl http://localhost:8000/api/conversations \
  -H "Authorization: Bearer $TOKEN"
# Returns: [] (empty conversation list for new user)
```

### Chat completion
```bash
curl -X POST http://localhost:8000/api/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "messages": [{"role": "user", "content": "Hello"}],
    "provider_key": "ollama",
    "model": "llama3",
    "api_key": ""
  }'
```

### Cost logs
```bash
curl "http://localhost:8000/api/logs/summary?period=today" \
  -H "Authorization: Bearer $TOKEN"
```

## Key Architecture Points

- **Auth is mandatory** — sign in via Supabase Auth before using any feature
- **SQLite is primary** — all data lives locally first, scoped by authenticated `user_id`
- **Supabase is secondary** — optional cloud backup & multi-device sync
- **Frontend → Backend only** — the frontend never touches any database
- **All API calls authenticated** — `Authorization: Bearer <token>` on every request (except auth endpoints)
- **SSE streaming** — chat completions stream via Server-Sent Events
- **Fernet encryption** — API keys are encrypted at rest in SQLite
- **Soft-deletes** — conversations and messages use `deleted_at` instead of hard delete
- **UUID v4 IDs** — all records use UUIDs for cross-device sync safety
- **Overlay** — the floating chat window (not "session") preserves state across hide/show
- **Structured logging** — JSON logs in `imax.log` with rotation (10 MB × 5 files)
- **Offline-capable** — after initial sign-in, cached auth session enables full offline operation
