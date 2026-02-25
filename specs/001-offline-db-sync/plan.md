# Implementation Plan: Hybrid Offline-First Storage with Supabase Cloud Sync

**Branch**: `001-offline-db-sync` | **Date**: 2026-02-23 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/001-offline-db-sync/spec.md`

## Summary

Build IMAx as a free, open-source AI assistant with hybrid offline-first storage. All data is stored locally in SQLite (primary) with optional bidirectional Supabase cloud sync. Users authenticate via Supabase Auth (email/password or Google OAuth) before accessing any functionality; cached auth sessions enable full offline operation after initial sign-in. The FastAPI backend mediates all data access, logs comprehensive cost/token metadata, and exposes a REST API consumed by the React/Tauri frontend. Key additions since the original plan: mandatory auth middleware on all backend routes, "session" → "overlay" terminology rename (22+ code references), structured JSON file logging, inline provider verification UI, and overlay window state persistence.

## Technical Context

**Language/Version**: Python 3.11+ (backend), TypeScript 5.8.3 (frontend), Rust (Tauri shell)
**Primary Dependencies**: FastAPI 0.115.x, React 19.1, Tauri v2, Supabase Python SDK 2.12.x, aiosqlite 0.20.x, httpx 0.28.x, tiktoken 0.8.x, cryptography 44.x
**Storage**: SQLite via aiosqlite (local primary), Supabase PostgreSQL (cloud sync target)
**Testing**: Manual verification (v1) — tsc --noEmit, vite build, cargo check, uvicorn startup
**Target Platform**: Windows/macOS/Linux desktop (Tauri v2), browser dev mode
**Project Type**: Desktop application (Tauri + React frontend, FastAPI backend)
**Performance Goals**: Dashboard loads in <2s (SC-005), app starts in <3s (SC-007), sync within 30s (SC-002)
**Constraints**: Offline-capable after initial auth, <200ms local DB operations, content-protected windows
**Scale/Scope**: Single-user per device, multi-tenant via Supabase, 8 database tables, 12+ frontend pages, 8 backend routers, 26+ API endpoints

### Current Codebase State

**Implemented (committed)**:
- Full backend: 8 routers (chat, conversations, system_prompts, providers, logs, settings, auth, sync), DatabaseService (1116 lines), SyncService (394 lines), ai_service, cost_tracker, encryption
- Full frontend: 12+ pages, sidebar, auth context, route guards (RequireAuth/GuestOnly), API client (26 functions), all hooks
- Tauri: main window (dashboard), dynamic session window (floating overlay), 7 commands
- Supabase: 7 tables with sync columns (user_id, deleted_at, sync_status), RLS policies

**Gaps identified (must address)**:
1. No auth middleware on backend data routes — routers don't validate JWT tokens
2. Frontend API client sends no Authorization header — auth tokens stored but unused
3. `/session` route has no RequireAuth guard
4. 22+ "session" → "overlay" renames needed (Rust commands, window labels, routes, TSX)
5. No structured logging — only basic `logging.basicConfig(INFO)`
6. No provider verification inline UI — endpoint exists but no status indicator component
7. No overlay state persistence — conversation resets on hide/show
8. `MessageResponse` model has duplicate `created_at` field (bug)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Notes |
|---|-----------|--------|-------|
| I | Free & Open Source | PASS | No license gates, no telemetry, no premium tiers. FR-012 explicitly forbids all of these. |
| II | Comprehensive Cost & Usage Tracking | PASS | FR-005/FR-006/FR-007/FR-008 cover cost logging, pricing tables, and dashboard. cost_tracker.py + pricing.py implemented. |
| III | Offline-First Local Storage | PASS | SQLite is primary (FR-001). Supabase is optional sync (FR-002). FR-003 confirms offline after initial auth. DatabaseService writes SQLite first, then enqueues sync. |
| IV | Pluely-Compatible UI & Window Architecture | PASS | Frontend reuses pluely components. Multi-window: dashboard (main) + overlay (floating). Content protection enabled. |
| V | Multi-Provider Support | PASS | 9 built-in providers + custom curl templates (FR-013). API keys encrypted via Fernet (FR-009). |
| VI | Graceful Tauri Degradation | PASS | FR-011 requires degradation. Frontend uses try/catch dynamic imports for Tauri APIs. |
| VII | Simplicity & YAGNI | PASS | No ORM (raw SQL via aiosqlite). Single FastAPI service. Polling sync (not realtime). DatabaseService is a thin wrapper, not a repository pattern. |
| VIII | Supabase Auth & Auth Gating | PASS | FR-018/FR-023 mandate auth gate. FR-025 adds local fallback. Auth router has 5 endpoints. **Gap**: No JWT middleware on data routes — must be added. |
| IX | Stealth & Content Protection | PASS | `contentProtected: true` on main window. Dynamic session window also sets it. |

**Gate result**: PASS — no violations. Gap in Principle VIII (missing JWT middleware) is a known implementation gap, not a design violation. Addressed in research R9.

### Post-Design Constitution Re-Check

| # | Principle | Post-Design | Notes |
|---|-----------|-------------|-------|
| I | Free & Open Source | PASS | No new dependencies add licensing gates. Python `logging` is stdlib. `PyJWT` (for JWT verification) is MIT licensed. |
| II | Cost & Usage Tracking | PASS | No changes to cost tracking. Structured logging (R11) adds observability without affecting cost tracking. |
| III | Offline-First | PASS | JWT verification is local via `SUPABASE_JWT_SECRET` (R9) — no network call. Auth fallback (R14) enables full offline operation. |
| IV | Pluely-Compatible UI | PASS | Inline provider verification (R12) follows shadcn/ui patterns. Overlay rename (R10) is cosmetic. |
| V | Multi-Provider | PASS | No changes to provider architecture. |
| VI | Tauri Degradation | PASS | Overlay state persistence (R13) relies on Tauri hide/show — browser dev mode simply closes the tab (graceful). |
| VII | Simplicity & YAGNI | PASS | All additions use minimal deps: stdlib logging, single `get_current_user` dependency, inline UI component. No new frameworks. |
| VIII | Supabase Auth | PASS | R9 adds the missing JWT middleware. R14 implements cached session fallback. Both satisfy FR-018/FR-023/FR-025. |
| IX | Stealth & Content Protection | PASS | No changes. Overlay window inherits content protection. |

**Post-design gate: PASS** — all 9 principles satisfied. No violations to justify. No Complexity Tracking section needed.

## Project Structure

### Documentation (this feature)

```text
specs/001-offline-db-sync/
├── plan.md              # This file
├── research.md          # Phase 0 output — 14 research items (R1–R14)
├── data-model.md        # Phase 1 output — 8 table schemas
├── quickstart.md        # Phase 1 output — developer setup guide
├── contracts/
│   └── api.md           # Phase 1 output — REST API contract (30+ endpoints)
├── checklists/
│   └── spec-quality.md  # 53-item quality checklist
└── tasks.md             # Phase 2 output (generated by /speckit.tasks)
```

### Source Code (repository root)

```text
IMAx/
├── backend/
│   ├── main.py                    # FastAPI app, lifespan, CORS, router mounting
│   ├── requirements.txt           # Python dependencies
│   ├── config/
│   │   ├── settings.py            # Pydantic BaseSettings from .env
│   │   └── pricing.py             # Per-model pricing tables (9 providers)
│   ├── models/
│   │   ├── chat.py                # Chat/completion request/response models
│   │   ├── logs.py                # Cost log + usage summary models
│   │   ├── provider.py            # System prompt + provider config models
│   │   └── settings.py            # User settings + sync queue models
│   ├── routers/
│   │   ├── auth.py                # Auth endpoints (login, signup, google, refresh, logout)
│   │   ├── chat.py                # SSE streaming completions
│   │   ├── conversations.py       # Conversation CRUD
│   │   ├── system_prompts.py      # System prompt CRUD
│   │   ├── providers.py           # Provider config CRUD + verification
│   │   ├── logs.py                # Cost logs + analytics
│   │   ├── settings.py            # User settings CRUD
│   │   └── sync.py                # Sync test/trigger/status
│   ├── services/
│   │   ├── ai_service.py          # Multi-provider streaming (9 providers)
│   │   ├── cost_tracker.py        # Token counting + cost calculation
│   │   ├── database_service.py    # SQLite CRUD + sync queue (1116 lines)
│   │   ├── encryption.py          # Fernet encrypt/decrypt API keys
│   │   ├── supabase_service.py    # Supabase client factory + connection test
│   │   └── sync_service.py        # Background sync polling (394 lines)
│   └── migrations/
│       ├── 001_add_sync_columns.sql    # Supabase: add user_id, deleted_at, sync_status
│       └── 002_enable_rls.sql          # Supabase: RLS policies per table
├── src/
│   ├── App.tsx                    # Overlay window root component
│   ├── main.tsx                   # React entry point
│   ├── global.css                 # Tailwind CSS v4 styles
│   ├── components/
│   │   ├── Sidebar.tsx            # Dashboard sidebar navigation
│   │   ├── ui/                    # shadcn/Radix UI primitives
│   │   ├── Empty/                 # Empty state components
│   │   ├── Header/                # App header
│   │   ├── Markdown/              # Markdown renderer
│   │   ├── Selection/             # Selection UI
│   │   └── TextInput/             # Chat input component
│   ├── config/
│   │   ├── constants.ts           # App constants, backend URL
│   │   ├── ai-providers.constants.ts  # Provider definitions
│   │   └── shortcuts.ts           # Keyboard shortcuts
│   ├── contexts/
│   │   ├── app.context.tsx        # App-wide state (conversations, prompts, providers)
│   │   ├── auth.context.tsx       # Auth state (session, login, signup, refresh, logout)
│   │   └── theme.context.tsx      # Theme state
│   ├── hooks/                     # 18 hooks (useApp, useChatCompletion, useSettings, etc.)
│   ├── layouts/
│   │   ├── DashboardLayout.tsx    # Dashboard with sidebar
│   │   └── ErrorLayout.tsx        # Error boundary
│   ├── lib/
│   │   ├── api.ts                 # ApiClient + 26 typed API functions
│   │   ├── storage/               # localStorage utilities
│   │   └── utils.ts               # Utility functions
│   ├── pages/                     # 12+ page components
│   ├── routes/
│   │   └── index.tsx              # Route definitions + RequireAuth/GuestOnly guards
│   └── types/                     # TypeScript type definitions
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs                 # Tauri commands + window management
│   │   └── main.rs                # Entry point
│   ├── tauri.conf.json            # Window config, bundle settings
│   └── capabilities/
│       └── default.json           # Tauri permissions
└── public/                        # Static assets
```

**Structure Decision**: Desktop application with separate frontend (React/TypeScript) and backend (FastAPI/Python) in a single `IMAx/` directory. Tauri provides the desktop shell. This matches the existing codebase structure established during the initial 55-task build.
