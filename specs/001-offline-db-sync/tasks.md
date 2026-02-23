# Tasks: Hybrid Offline-First Storage with Supabase Cloud Sync

**Input**: Design documents from `/specs/001-offline-db-sync/`  
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md

**Tests**: Not included — spec specifies "Manual verification for v1; pytest planned for v2."

**Organization**: Tasks grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Exact file paths included in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add new dependencies and configuration needed by all user stories

- [x] T001 Add aiosqlite dependency to backend/requirements.txt
- [x] T002 [P] Add sync and database settings (supabase_sync_enabled, supabase_sync_interval_sec, sqlite_path) to backend/config/settings.py
- [x] T003 [P] Create sync and auth TypeScript types in IMAx/src/types/sync.ts (SyncStatus, SyncState, AuthSession, SyncSettings)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T004 [P] Update Pydantic models in backend/models/chat.py — add user_id (UUID|None), deleted_at (datetime|None), sync_status (str) fields to Conversation and Message models
- [x] T005 [P] Update Pydantic models in backend/models/logs.py — add user_id (UUID|None), sync_status (str) fields to CostLog model
- [x] T006 [P] Update Pydantic models in backend/models/provider.py — add user_id (UUID|None), sync_status (str) fields to ProviderConfig model
- [x] T007 [P] Create Pydantic models for SystemPrompt, UserSettings, ApiKeyPool, SyncQueueItem in backend/models/settings.py (new file)
- [x] T008 Create DatabaseService with SQLite connection management, WAL mode, schema creation (all 8 tables from data-model.md) in backend/services/database_service.py
- [x] T009 Wire DatabaseService startup (init_db) and shutdown (close) into FastAPI lifespan in backend/main.py

**Checkpoint**: Foundation ready — SQLite database file created on startup with all tables. User story implementation can begin.

---

## Phase 3: User Story 1 — Offline-First Chat Experience (Priority: P1) 🎯 MVP

**Goal**: All CRUD operations work fully offline against local SQLite. No Supabase dependency required.

**Independent Test**: Start IMAx with no Supabase credentials. Send messages to Ollama. Close and reopen. Verify all conversations, messages, system prompts, provider configs, settings, and cost logs are intact.

### DatabaseService CRUD Methods

- [X] T010 [US1] Implement conversation CRUD methods (create, get_by_id, list_all, update, soft_delete) in backend/services/database_service.py
- [X] T011 [US1] Implement message CRUD methods (create, list_by_conversation, with conversation aggregate updates) in backend/services/database_service.py
- [X] T012 [P] [US1] Implement system_prompts CRUD methods (create, get_by_id, list_all, update, delete) in backend/services/database_service.py
- [X] T013 [P] [US1] Implement provider_configs CRUD methods (create, get_by_id, list_all, update, delete) in backend/services/database_service.py
- [X] T014 [P] [US1] Implement user_settings CRUD methods (get_or_create, update) in backend/services/database_service.py
- [X] T015 [P] [US1] Implement api_key_pool CRUD methods (create, list_by_provider, update, delete) in backend/services/database_service.py
- [X] T016 [US1] Implement cost_logs insert and basic query methods (list, get_by_conversation) in backend/services/database_service.py

### Router Refactors

- [X] T017 [US1] Refactor backend/routers/conversations.py — replace all get_supabase() calls with DatabaseService methods, add soft-delete (set deleted_at instead of hard delete), add markdown export endpoint
- [X] T018 [US1] Refactor backend/routers/chat.py — replace get_supabase() calls with DatabaseService methods for conversation creation, message saving, and cost logging; fix silent except:pass error handling
- [X] T019 [P] [US1] Refactor backend/routers/system_prompts.py — replace get_supabase() calls with DatabaseService methods
- [X] T020 [P] [US1] Refactor backend/routers/providers.py — replace get_supabase() calls with DatabaseService methods
- [X] T021 [P] [US1] Refactor backend/routers/settings.py — replace get_supabase() calls with DatabaseService methods
- [X] T022 [US1] Refactor backend/routers/logs.py — replace get_supabase() calls with DatabaseService methods
- [X] T023 [US1] Update GET /health endpoint in backend/main.py to report SQLite connection status, db file path, and size_bytes
- [X] T024 [US1] Implement seed data logic in DatabaseService — insert default system prompts and user settings on first run (check if tables are empty)

**Checkpoint**: At this point, IMAx runs fully offline. All CRUD works against SQLite. No Supabase needed.

---

## Phase 4: User Story 2 — Supabase Cloud Sync (Priority: P2)

**Goal**: Local SQLite data syncs bidirectionally with a user-configured Supabase instance. Multi-device access works with auth-based isolation.

**Independent Test**: Configure Supabase on Device A. Create conversations. Configure same Supabase on Device B. Verify data appears. Disconnect Device A, create data, reconnect. Verify sync.

### Sync Engine (Backend)

- [x] T025 [US2] Add sync_queue table creation to SQLite schema in backend/services/database_service.py
- [x] T026 [US2] Add sync enqueue helper method to DatabaseService — automatically creates sync_queue entries on insert/update/delete operations when Supabase is configured
- [x] T027 [US2] Create SyncService with push logic (dequeue sync_queue items, upsert to Supabase, mark synced) in backend/services/sync_service.py
- [x] T028 [US2] Add pull logic to SyncService — fetch records from Supabase where updated_at > last_sync_at, upsert into SQLite
- [x] T029 [US2] Add conflict resolution to SyncService — compare updated_at timestamps, keep newer version (last-write-wins)
- [x] T030 [US2] Add background polling task (asyncio.create_task with configurable interval) to SyncService in backend/services/sync_service.py

### Auth & Supabase Integration (Backend)

- [x] T031 [US2] Create auth router with login, signup, refresh, logout endpoints proxying to Supabase Auth in backend/routers/auth.py
- [x] T032 [US2] Create sync router with test-connection, trigger, status endpoints in backend/routers/sync.py
- [x] T033 [US2] Refactor backend/services/supabase_service.py — make get_supabase_for_user() use access_token from auth session, add connection test method
- [x] T034 [US2] Register sync and auth routers in backend/main.py, start/stop SyncService background task in lifespan

### Supabase Schema Migration

- [x] T035 [P] [US2] Create Supabase migration to add user_id, deleted_at, sync_status columns to all IMAx tables (conversations, messages, cost_logs, system_prompts, provider_configs, api_key_pool, user_settings)
- [x] T036 [P] [US2] Create Supabase migration to enable RLS on all IMAx tables and create policies (auth.uid() = user_id for SELECT, INSERT, UPDATE, DELETE)

### Frontend Integration

- [x] T037 [US2] Add sync and auth API methods (testConnection, triggerSync, getSyncStatus, login, signup, refresh, logout) to IMAx/src/lib/api.ts
- [x] T038 [P] [US2] Create useAuth hook with login/signup/logout state management in IMAx/src/hooks/useAuth.ts
- [x] T039 [P] [US2] Create useSync hook with sync status polling, manual trigger, connection test in IMAx/src/hooks/useSync.ts
- [x] T040 [US2] Add sync settings section to settings page — Supabase URL, anon key, enable/disable toggle, test connection button, sync status indicator

**Checkpoint**: At this point, offline + cloud sync works. Data syncs bidirectionally with Supabase. Multi-device access via auth.

---

## Phase 5: User Story 3 — Comprehensive Cost and Usage Tracking (Priority: P3)

**Goal**: Dashboard shows daily cost trends, per-model breakdowns, and summary statistics. Individual cost logs are searchable and filterable.

**Independent Test**: Send 10 messages across 3 providers/models. Open Dashboard — verify totals match. Open Cost Analytics — verify each request logged with correct metadata. Filter by model — verify counts.

### Backend Queries

- [ ] T041 [P] [US3] Implement cost summary query (today/week/month/all aggregation: total_cost, total_requests, total_input_tokens, total_output_tokens, avg_latency) in backend/services/database_service.py
- [ ] T042 [P] [US3] Implement daily cost breakdown query (group by date, sum cost + requests for chart data) in backend/services/database_service.py
- [ ] T043 [P] [US3] Implement per-model usage breakdown query (group by model+provider, sum cost + tokens + requests) in backend/services/database_service.py
- [ ] T044 [US3] Update backend/routers/logs.py — wire GET /api/logs/summary, GET /api/logs/daily, GET /api/logs/models to DatabaseService queries; add search/filter params (provider_key, model, from, to) to GET /api/logs/costs

### Frontend Display

- [ ] T045 [P] [US3] Update Dashboard page with cost summary cards (today/week/month/all totals) and daily trend chart data from API
- [ ] T046 [P] [US3] Update Cost Analytics page with filterable cost log table, search by model/provider, date range picker

**Checkpoint**: Full cost visibility — Dashboard and Analytics pages show accurate, filterable data sourced from SQLite.

---

## Phase 6: User Story 4 — Pluely Flaw Fixes (Priority: P4)

**Goal**: Remove all license gates, telemetry, fix known issues. All features free, no tracking.

**Independent Test**: Navigate all pages — no license prompts appear. Monitor network — no requests to PostHog or pluely.com. All features work without premium unlock.

- [ ] T047 [P] [US4] Audit and remove any remaining license validation, activation dialogs, or premium gate code in IMAx/src/ (components, hooks, contexts)
- [ ] T048 [P] [US4] Audit and remove any analytics/telemetry code (PostHog, Mixpanel, etc.) in IMAx/src/
- [ ] T049 [P] [US4] Verify all AI API calls in backend/services/ai_service.py go directly to provider endpoints — no proxy or middleware servers
- [ ] T050 [US4] Replace silent except:pass error handling in backend/routers/chat.py with proper error logging and graceful degradation (return partial response, log error detail)
- [ ] T051 [P] [US4] Review and improve window visibility handling for Windows in IMAx/src/hooks/useWindow.ts (fix hide/show toggle artifacts during screen share)

**Checkpoint**: IMAx is fully free, no telemetry, improved error handling and window behavior.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T052 [P] Integrate backend/services/encryption.py for API key encrypt/decrypt in DatabaseService — encrypt on save, decrypt on read for provider_configs and api_key_pool
- [ ] T053 [P] Add structured error logging (Python logging module) across all routers — replace print statements with logger.error/warning/info
- [ ] T054 Update .specify/memory/constitution.md with Amendment 1 (Principle III: SQLite primary storage) and Amendment 2 (Principle VII: aiosqlite alongside Supabase SDK), bump version
- [ ] T055 Run quickstart.md validation — follow setup guide end-to-end, verify backend starts, SQLite created, health endpoint responds, frontend builds and connects

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — **BLOCKS all user stories**
- **US1 (Phase 3)**: Depends on Foundational (Phase 2) — **BLOCKS US2 and US3** (routers must work offline first)
- **US2 (Phase 4)**: Depends on US1 (Phase 3) — sync engine builds on top of working DatabaseService CRUD
- **US3 (Phase 5)**: Depends on US1 (Phase 3) — cost queries depend on DatabaseService and cost_logs being populated
- **US4 (Phase 6)**: Depends on Foundational (Phase 2) — can run in parallel with US2 or US3
- **Polish (Phase 7)**: Depends on US1 and US2 being complete

### User Story Dependencies

- **US1 (P1)**: Foundation → US1. No dependencies on other stories. **This is the MVP.**
- **US2 (P2)**: Foundation → US1 → US2. Sync builds on working offline CRUD.
- **US3 (P3)**: Foundation → US1 → US3. Analytics queries build on working cost_logs. Can run parallel with US2.
- **US4 (P4)**: Foundation → US4. Independent — audit tasks touch different files. Can run parallel with US1/US2/US3.

### Within Each User Story

- DatabaseService CRUD methods before router refactors
- Backend endpoints before frontend integration
- Core implementation before edge cases (soft-delete, export, conflict resolution)

### Parallel Opportunities

**Phase 1**: T002 and T003 can run in parallel (different files)

**Phase 2**: T004, T005, T006, T007 can all run in parallel (different model files)

**Phase 3 (US1)**: T012–T015 can run in parallel (independent entity CRUD). T019–T021 can run in parallel (different router files)

**Phase 4 (US2)**: T035 and T036 can run in parallel (different migrations). T038 and T039 can run in parallel (different hooks)

**Phase 5 (US3)**: T041, T042, T043 can all run in parallel (independent queries). T045 and T046 can run in parallel (different pages)

**Phase 6 (US4)**: T047, T048, T049, T051 can all run in parallel (independent audit tasks on different files)

**Phase 7**: T052 and T053 can run in parallel (different concerns)

---

## Parallel Example: User Story 1 (Phase 3)

```text
# Step 1: Parallel CRUD methods (independent entities, same file but different methods)
T010: Conversation CRUD in database_service.py
T011: Message CRUD in database_service.py (depends on T010 for conversation reference)

# Step 2: Parallel independent entity CRUD
T012: System prompts CRUD  ──┐
T013: Provider configs CRUD ──┼── All parallel (different methods, no cross-dependencies)
T014: User settings CRUD   ──┤
T015: API key pool CRUD    ──┘

# Step 3: Cost logs (depends on conversation CRUD from T010)
T016: Cost logs insert + basic queries

# Step 4: Parallel router refactors (different files)
T017: conversations.py  ──┐
T018: chat.py            ──┤
T019: system_prompts.py  ──┼── Different files, each depends on its CRUD methods
T020: providers.py       ──┤
T021: settings.py        ──┤
T022: logs.py            ──┘

# Step 5: Finishing touches
T023: Health endpoint update
T024: Seed default data
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (3 tasks)
2. Complete Phase 2: Foundational (6 tasks)
3. Complete Phase 3: User Story 1 (15 tasks)
4. **STOP and VALIDATE**: Start backend, verify SQLite created, test all CRUD endpoints, verify offline operation
5. This is the deployable MVP — IMAx works fully offline

### Incremental Delivery

1. Setup + Foundational → Foundation ready (9 tasks)
2. Add US1 → Test offline CRUD → **MVP!** (24 tasks cumulative)
3. Add US3 → Test cost analytics → Cost tracking works (30 tasks cumulative)
4. Add US2 → Test sync + auth → Multi-device works (46 tasks cumulative)
5. Add US4 → Test pluely fixes → All flaws addressed (51 tasks cumulative)
6. Polish → Final validation (55 tasks total)

### Note on US3 before US2

US3 (Cost Analytics) can be implemented before US2 (Sync) since cost queries only need the local SQLite database from US1. This provides faster visible value — users see their spending immediately without needing cloud sync configured.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to specific user story for traceability
- No test tasks — spec uses manual verification for v1
- Commit after each task or logical group
- Stop at any checkpoint to validate the story independently
- Total: 55 tasks (3 setup + 6 foundational + 15 US1 + 16 US2 + 6 US3 + 5 US4 + 4 polish)
