# Implementation Plan: Hybrid Offline-First Storage with Supabase Cloud Sync

**Branch**: `001-offline-db-sync` | **Date**: 2026-02-23 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/001-offline-db-sync/spec.md`

## Summary

IMAx currently uses Supabase PostgreSQL as its only data store — all CRUD operations in the FastAPI backend call the Supabase SDK directly. This plan adds SQLite as the primary local database (via `aiosqlite`) and makes Supabase an optional cloud sync target. The sync engine uses a background polling task with a `sync_queue` table to track pending changes. Multi-user isolation is enforced via Supabase Auth + RLS policies when cloud sync is active. All entities gain `user_id`, `deleted_at` (soft-delete), and `sync_status` columns.

## Technical Context

**Language/Version**: Python 3.11+ (backend), TypeScript 5.8 (frontend)  
**Primary Dependencies**: FastAPI 0.115.6, aiosqlite (NEW), supabase-py 2.12.0, React 19, Tauri v2, shadcn/ui  
**Storage**: SQLite (primary, local) + Supabase PostgreSQL (optional, cloud sync)  
**Testing**: Manual verification for v1; pytest planned for v2  
**Target Platform**: Windows/macOS/Linux desktop (Tauri) + browser (dev mode)  
**Project Type**: Desktop app (Tauri shell) with Python backend  
**Performance Goals**: <2s dashboard load, <3s app startup, <5s sync cycle  
**Constraints**: Fully offline-capable, no telemetry, no license gates  
**Scale/Scope**: Single-user per device, multi-user per Supabase project

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Free & Open Source | PASS | No license gates, no telemetry, no premium features |
| II. Comprehensive Cost Tracking | PASS | Every completion logs tokens, cost, latency to SQLite + optionally Supabase |
| III. Backend-Mediated Storage | **AMENDMENT REQUIRED** | Current text says "to Supabase" only. Now SQLite is primary + Supabase optional. Core intent preserved: frontend NEVER touches DB. Amendment: change "to Supabase" → "to local SQLite (primary) and optionally to Supabase (cloud sync)" |
| IV. Pluely-Compatible UI | PASS | UI components preserved from pluely; shadcn/ui additions follow same Radix + Tailwind patterns |
| V. Multi-Provider Support | PASS | All 9 providers + custom providers supported |
| VI. Graceful Tauri Degradation | PASS | Frontend works in browser + Tauri |
| VII. Simplicity & YAGNI | **JUSTIFIED DEVIATION** | Adding `DatabaseService` abstraction layer and `sync_queue` table adds complexity. Justified: without this, every router would duplicate SQLite/Supabase branching logic. The abstraction is minimal (thin wrapper, not an ORM). Also: "No ORM—Supabase client SDK handles all database operations" must be amended to allow aiosqlite alongside Supabase SDK. |

**Gate result**: PASS with 2 constitution amendments documented below.

### Required Constitution Amendments

**Amendment 1 — Principle III**:
- Current: "All persistent data MUST flow through the FastAPI backend **to Supabase**."
- New: "All persistent data MUST flow through the FastAPI backend **to local SQLite (primary) and optionally to Supabase (cloud sync)**."
- Also: Remove "No SQLite, no Tauri SQL plugin, no direct database drivers in the frontend." → Replace with "No direct database drivers in the **frontend**. The backend uses aiosqlite for local storage."
- Version bump: MINOR (expanding guidance, not redefining principle)

**Amendment 2 — Principle VII**:
- Current: "No ORM—Supabase client SDK handles all database operations."
- New: "No ORM—aiosqlite handles local SQLite operations and Supabase client SDK handles cloud sync operations."
- Version bump: PATCH (clarification)

## Project Structure

### Documentation (this feature)

```text
specs/001-offline-db-sync/
├── plan.md              # This file
├── research.md          # Phase 0: technology decisions
├── data-model.md        # Phase 1: entity definitions
├── quickstart.md        # Phase 1: setup & verification guide
├── contracts/
│   └── api.md           # Phase 1: REST API contracts
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 output (NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
IMAx/
├── backend/
│   ├── main.py                     # FastAPI app + startup hooks (DB init)
│   ├── requirements.txt            # + aiosqlite
│   ├── config/
│   │   ├── settings.py             # + supabase_sync_* settings
│   │   └── pricing.py              # Unchanged
│   ├── models/
│   │   ├── chat.py                 # + sync_status, deleted_at fields
│   │   ├── logs.py                 # + user_id, sync_status
│   │   └── provider.py             # + user_id, sync_status
│   ├── services/
│   │   ├── ai_service.py           # Unchanged (streaming)
│   │   ├── cost_tracker.py         # Unchanged (token counting)
│   │   ├── encryption.py           # Unchanged (Fernet)
│   │   ├── supabase_service.py     # Refactored for auth-aware client
│   │   ├── database_service.py     # NEW — SQLite CRUD + sync enqueue
│   │   └── sync_service.py         # NEW — background sync engine
│   └── routers/
│       ├── chat.py                 # Refactored → DatabaseService
│       ├── conversations.py        # Refactored → DatabaseService
│       ├── logs.py                 # Refactored → DatabaseService
│       ├── system_prompts.py       # Refactored → DatabaseService
│       ├── providers.py            # Refactored → DatabaseService
│       ├── settings.py             # Refactored + sync settings
│       ├── sync.py                 # NEW — sync control endpoints
│       └── auth.py                 # NEW — Supabase Auth proxy
├── src/
│   ├── components/
│   │   └── (existing + new sync/auth UI)
│   ├── hooks/
│   │   └── (existing + useSync, useAuth)
│   ├── lib/
│   │   └── api.ts                  # + sync, auth endpoint calls
│   └── types/
│       └── (existing + sync, auth types)
└── src-tauri/
    └── (unchanged)
```

**Structure Decision**: Web application pattern (backend/ + src/). The existing structure is preserved. New files are added within the existing directory layout. No structural reorganization needed.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle III: SQLite as primary storage | Offline-first architecture requires local DB that works without network | Pure Supabase means app is unusable offline — violates core feature requirement |
| Principle VII: aiosqlite driver in backend | SQLite needs a database driver; there is no SDK equivalent for local SQLite | Raw sql3 module is synchronous and would block the FastAPI event loop |
| DatabaseService abstraction layer | All 6 routers currently call `get_supabase()` directly — without abstraction, every router would duplicate SQLite/Supabase branching | Direct SQLite calls in each router would be 6× more code with inconsistent error handling |

## Phase 0 Artifacts

- [research.md](research.md) — 8 research items covering aiosqlite, Supabase Auth+RLS, sync architecture, soft-delete, DB init, shadcn/ui, Supabase schema migration, backend refactor pattern

## Phase 1 Artifacts

- [data-model.md](data-model.md) — 8 entities: conversations, messages, cost_logs, system_prompts, provider_configs, user_settings, api_key_pool, sync_queue
- [contracts/api.md](contracts/api.md) — Full REST API contract: health, conversations, chat (SSE), cost logs, system prompts, providers, settings, sync, auth
- [quickstart.md](quickstart.md) — Setup guide: prerequisites, install, backend config, frontend dev, provider config, cloud sync, verification

## Implementation Order (high-level)

The following is the recommended implementation sequence, to be expanded into detailed tasks by `/speckit.tasks`:

1. **Foundation** — `DatabaseService` abstraction + SQLite schema init + aiosqlite dependency
2. **Core CRUD** — Refactor all 6 routers from `get_supabase()` → `DatabaseService`
3. **Data Model Updates** — Add `user_id`, `deleted_at`, `sync_status` to all entities; update Pydantic models
4. **Sync Engine** — `sync_queue` table, `SyncService` with background polling, conflict resolution (last-write-wins)
5. **Auth Layer** — Supabase Auth proxy endpoints, auth-aware Supabase client, auth headers in frontend API client
6. **Supabase Migration** — Add missing columns, RLS policies, sync_queue table to Supabase schema
7. **Frontend Updates** — Sync status UI, auth flow, settings for sync configuration
8. **Verification** — End-to-end offline/online cycle, sync roundtrip, soft-delete propagation
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
