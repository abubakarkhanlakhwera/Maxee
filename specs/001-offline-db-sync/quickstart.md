# Quickstart: IMAx Hybrid Offline-First Storage

**Date**: 2026-02-23  
**Feature**: 001-offline-db-sync

## Prerequisites

- **Node.js** 18+ and **npm** (for frontend)
- **Python** 3.11+ and **pip** (for backend)
- **Rust** toolchain (for Tauri)
- **Supabase** project (optional — only for cloud sync)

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

## 2. Backend Setup

Create `backend/.env`:
```env
# Required
ENCRYPTION_KEY=your-fernet-key-here

# Optional — only if you want cloud sync
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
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

## 3. Frontend Development

```bash
# Browser dev (no Tauri)
npm run dev

# Desktop dev (with Tauri)
npm run tauri dev
```

The frontend connects to the backend at `http://localhost:8000` by default.

## 4. Configure AI Provider

1. Open IMAx → Settings → Providers
2. Select a provider (e.g., OpenAI)
3. Enter your API key
4. Select a model
5. Start chatting

## 5. Enable Cloud Sync (Optional)

1. Create a free Supabase project at https://supabase.com
2. Run the migration to add IMAx tables (if not already present):
   - Use the Supabase Dashboard SQL Editor
   - Or apply via CLI: `supabase db push`
3. In IMAx → Settings → Cloud Sync:
   - Enter your Supabase URL
   - Enter your Supabase anon key
   - Click "Test Connection"
   - Enable sync
4. Sign up or log in with email/password
5. Data starts syncing automatically every 30 seconds

## 6. Verify It Works

### Offline mode
```bash
# Backend health check
curl http://localhost:8000/health

# Expected: sqlite.connected = true, supabase.configured = false
```

### Chat completion
```bash
curl -X POST http://localhost:8000/api/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [{"role": "user", "content": "Hello"}],
    "provider": "ollama",
    "model": "llama3",
    "api_key": ""
  }'
```

### Cost logs
```bash
# After a few chats
curl http://localhost:8000/api/logs/summary?period=today
```

## Key Architecture Points

- **SQLite is primary** — all data lives locally first
- **Supabase is secondary** — optional cloud backup & multi-device sync  
- **Frontend → Backend only** — the frontend never touches any database
- **SSE streaming** — chat completions stream via Server-Sent Events
- **Fernet encryption** — API keys are encrypted at rest in SQLite
- **Soft-deletes** — conversations and messages use `deleted_at` instead of hard delete
- **UUID v4 IDs** — all records use UUIDs for cross-device sync safety
