# Tasks: Hybrid Offline-First Storage with Supabase Cloud Sync

**Feature**: 001-offline-db-sync  
**Generated**: 2026-02-23  
**Total Tasks**: 38  
**User Stories**: 4 (US1: P1, US2: P2, US3: P3, US4: P4)

**Context**: The initial 55-task build (T001–T055) is complete and committed. This task list addresses the **8 implementation gaps** identified in plan.md and ensures end-to-end auth integration, terminology rename, structured logging, and inline provider verification.

**Tests**: Not included — manual verification for v1.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story (e.g., [US1], [US2], [US3], [US4])
- Exact file paths included in descriptions

---

## Phase 1: Setup

Project initialization — add missing dependencies and configuration for JWT auth middleware.

- [x] T001 Add `PyJWT` (with cryptography extra: `PyJWT[cryptography]`) to backend/requirements.txt
- [x] T002 [P] Add `supabase_jwt_secret: str` field to Settings class in backend/config/settings.py — loaded from `SUPABASE_JWT_SECRET` env var, used for local JWT verification (R9)

> **Checkpoint**: `pip install -r backend/requirements.txt` succeeds. `import jwt` works in Python. `settings.supabase_jwt_secret` reads from `.env`.

---

## Phase 2: Foundational (Blocking)

Tasks in this phase address the 8 identified implementation gaps and MUST complete before any user story phase.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Bug Fix (Gap 8)

- [x] T003 [P] Fix `MessageResponse` model duplicate `created_at` field in backend/models/chat.py — remove the redundant declaration that shadows the inherited field

### Auth Middleware (Gap 1 — FR-018, FR-023, R9)

Create the `get_current_user` FastAPI dependency, then add it to all 7 data router files. After T004 is complete, T005–T011 can run in parallel (different files).

- [x] T004 Create `get_current_user` FastAPI dependency in backend/services/auth_middleware.py — use `OAuth2PasswordBearer(tokenUrl="/api/auth/login")`, decode JWT with `jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")`, extract `user_id` from `sub` claim, return `{"user_id": str, "email": str}`. On `ExpiredSignatureError` in offline mode: accept token if signature valid (grace mode per R14). Raise `HTTPException(401)` for invalid tokens.
- [x] T005 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/conversations.py — pass `user["user_id"]` to every DatabaseService method call
- [x] T006 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/chat.py — pass `user["user_id"]` to conversation creation, message saving, and cost logging
- [x] T007 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/system_prompts.py — pass `user["user_id"]` to every DatabaseService method call
- [x] T008 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/providers.py — pass `user["user_id"]` to every DatabaseService method call
- [x] T009 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/logs.py — pass `user["user_id"]` to every DatabaseService method call
- [x] T010 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/settings.py — pass `user["user_id"]` to every DatabaseService method call
- [x] T011 [P] Add `user: dict = Depends(get_current_user)` to all endpoints in backend/routers/sync.py — pass `user["user_id"]` to sync operations and `user["access_token"]` (add to auth return) for Supabase RLS

### Frontend Auth Header (Gap 2 — FR-023, R14)

- [x] T012 [P] Add `Authorization: Bearer <token>` header to all API requests in src/lib/api.ts — read `imax_auth_session` from localStorage, extract `accessToken`, set on all fetch/SSE requests. Skip header for `/api/auth/*` endpoints. Handle missing/expired token by redirecting to `/auth`.

### Session → Overlay Rename (Gap 3 + Gap 4 — R10)

Rename all "session" references (meaning the floating chat window) to "overlay". "Session" is reserved exclusively for auth state. Tasks T013–T017 touch different files and can all run in parallel.

- [x] T013 [P] Rename session commands to overlay in src-tauri/src/lib.rs — `open_session` → `open_overlay`, `close_session` → `close_overlay`, `create_session_window` → `create_overlay_window`, `show_session_window` → `show_overlay_window`, window label `"session"` → `"overlay"`, URL path `"/session"` → `"/overlay"`
- [x] T014 [P] Rename `"session"` window label to `"overlay"` in src-tauri/capabilities/default.json
- [x] T015 [P] Rename `/session` route to `/overlay` and add `RequireAuth` guard in src/routes/index.tsx (fixes Gap 3 — unguarded route)
- [x] T016 [P] Rename "Start Session" button text to "Start Overlay" in src/components/Sidebar.tsx and src/pages/dashboard/index.tsx
- [x] T017 [P] Update `invoke("open_session")`/`invoke("close_session")` calls to `invoke("open_overlay")`/`invoke("close_overlay")` in src/hooks/useWindow.ts (and any other hooks referencing session invoke commands)

### Structured Logging (Gap 5 — FR-024, R11)

- [x] T018 [P] Create `JSONFormatter` class and `setup_logging()` function in backend/services/logging_service.py — `RotatingFileHandler` with 10 MB max, 5 file retention. JSON entries: `{"level": "INFO", "timestamp": "ISO-8601", "module": "conversations", "message": "..."}`. Log file at `imax.log` in SQLite database parent directory.
- [x] T019 Integrate `setup_logging()` in FastAPI lifespan startup in backend/main.py — replace existing `logging.basicConfig(level=logging.INFO)` with call to `setup_logging()`. Ensure all modules inherit the root logger configuration.

> **Checkpoint**: Verify foundational changes:
> 1. `uvicorn backend.main:app` starts without errors
> 2. `curl http://localhost:8000/api/conversations` returns `401 Unauthorized` (auth required)
> 3. Login via `POST /api/auth/login` returns access token
> 4. `curl -H "Authorization: Bearer <token>" http://localhost:8000/api/conversations` returns `200 OK`
> 5. `imax.log` created with structured JSON entries
> 6. `grep -r "open_session\|close_session\|\"session\"" src-tauri/ src/` returns no matches (overlay rename complete)

---

## Phase 3: User Story 1 — Offline-First Chat Experience (P1)

**Story Goal**: All data operations are scoped by authenticated `user_id`. SQLite schema enforces `user_id NOT NULL`. App works fully offline after initial sign-in using cached auth session. Overlay window preserves conversation state across hide/show cycles.

**Independent Test**: Log in → disable network → send messages to local Ollama → close app → reopen → verify cached session grants access → all data intact. Hide overlay → show overlay → conversation persists.

- [x] T020 [US1] Ensure all DatabaseService CRUD methods accept and use `user_id` parameter for query scoping in backend/services/database_service.py — add `WHERE user_id = ?` to all SELECT/UPDATE/DELETE queries, include `user_id` in all INSERT columns. Applies to all 7 entity types: conversations, messages, system_prompts, provider_configs, cost_logs, api_key_pool, user_settings.
- [x] T021 [US1] Ensure all SQLite `CREATE TABLE IF NOT EXISTS` statements enforce `user_id TEXT NOT NULL` in backend/services/database_service.py — verify constraint exists on all 7 syncable tables (conversations, messages, system_prompts, provider_configs, cost_logs, api_key_pool, user_settings)
- [x] T022 [P] [US1] Verify overlay window uses `.hide()` instead of `.close()`/`.destroy()` on `close_overlay` command in src-tauri/src/lib.rs — React component tree and scroll position must survive hide/show cycles (FR-021, R13). Fix if needed.
- [x] T023 [P] [US1] Ensure cached auth session enables offline app startup in src/contexts/auth.context.tsx — on mount: read `imax_auth_session` from localStorage → if token expired and Supabase unreachable, use cached `userId`/`email` to grant access (FR-025, R14) → attempt silent refresh when connectivity returns
- [x] T024 [P] [US1] Update health endpoint to include SQLite connection status in backend/main.py — return `sqlite: { connected: bool, path: str, size_bytes: int }` per contracts/api.md health contract

> **Checkpoint**: Verify offline-first operation:
> 1. Log in (requires network for first auth)
> 2. Create conversation → send message → verify SQLite `conversations` and `messages` rows have correct `user_id`
> 3. Restart app offline → cached session restores → all data intact
> 4. Open overlay → chat → hide overlay → show overlay → same conversation with scroll position preserved

---

## Phase 4: User Story 2 — Supabase Cloud Sync (P2)

**Story Goal**: When Supabase is configured, sync operations use the authenticated user's access token so RLS policies scope data per-user. Offline changes sync on reconnection.

**Independent Test**: Configure Supabase → create conversations → verify records in Supabase dashboard have correct `user_id`. Different user login → verify no data visible. Disconnect → create data → reconnect → verify sync catches up within 30s.

- [x] T025 [US2] Pass authenticated user's access token to Supabase client in SyncService and scope all sync push/pull by user_id in backend/services/sync_service.py — use `get_supabase_for_user(access_token)` so RLS policies filter by `auth.uid()`. Ensure sync_queue processing retrieves and uses the current user's token.
- [x] T026 [P] [US2] Ensure `get_supabase_for_user()` properly sets the user auth session on the Supabase client in backend/services/supabase_service.py — verify token is applied via `client.auth.set_session()` or `postgrest.auth()` so RLS policies activate
- [x] T027 [P] [US2] Verify sync settings UI sends authenticated API requests (Authorization header) for test-connection, trigger-sync, and sync-status endpoints in src/pages/settings/index.tsx
- [x] T028 [P] [US2] Verify sync router endpoints receive `user_id` from auth middleware and pass user context to SyncService calls in backend/routers/sync.py

> **Checkpoint**: Verify cloud sync with auth:
> 1. Configure Supabase → test connection → success
> 2. Enable sync → create conversation → verify Supabase record has correct `user_id`
> 3. Log in as different user → verify no data visible (RLS enforced)
> 4. Disable network → create data → re-enable → verify sync catches up within 30s

---

## Phase 5: User Story 3 — Comprehensive Cost and Usage Tracking (P3)

**Story Goal**: Cost tracking is scoped by authenticated `user_id`. Dashboard and analytics show only the current user's data.

**Independent Test**: Send 10 messages across 3 providers. Open Dashboard — verify totals match for current user only. Log in as different user — verify zero cost data. Filter by model — verify counts.

- [x] T029 [US3] Ensure `log_cost()` in backend/services/cost_tracker.py accepts and stores `user_id` from auth context — verify all cost log insertions include the authenticated user's ID
- [x] T030 [P] [US3] Verify dashboard summary cards call auth-scoped API endpoints (`/api/logs/summary`, `/api/logs/daily`, `/api/logs/models`) with Authorization header and display user-specific data in src/pages/dashboard/
- [x] T031 [P] [US3] Verify cost analytics page calls auth-scoped `/api/logs/costs` endpoint with Authorization header and displays only current user's filterable entries in src/pages/cost-analytics/

> **Checkpoint**: Verify user-scoped cost tracking:
> 1. Send chat completion → verify `cost_logs` entry has correct `user_id`
> 2. Open Dashboard → summary cards show data for current user only
> 3. Log in as different user → Dashboard shows zero/different data

---

## Phase 6: User Story 4 — Pluely Flaw Fixes (P4)

**Story Goal**: Provider verification shows inline status indicator (green checkmark/red error). No remaining pluely license gates, analytics, or telemetry.

**Independent Test**: Enter valid API key → Verify → green checkmark with latency. Enter invalid key → Verify → red error. Navigate all pages — no license prompts. Network monitor — no analytics requests.

- [x] T032 [US4] Create inline provider verification status indicator component — after clicking "Verify", display green checkmark icon + "Verified ({latency}ms)" on success, or red error icon + error message on failure, positioned inline next to the API key field in provider settings (FR-022, R12). Use existing `verifyProvider()` function from src/lib/api.ts. Component location: src/components/ or inline in settings page.
- [x] T033 [P] [US4] Audit codebase for any remaining pluely license gates, PostHog analytics, premium API paths, or telemetry — grep for `pluely.com`, `posthog`, `license.*check`, `premium`, `activation` in IMAx/src/ and IMAx/backend/ and remove any found references

> **Checkpoint**: Verify provider UI and pluely cleanup:
> 1. Enter valid API key → click Verify → green checkmark with latency shown inline next to key field
> 2. Enter invalid API key → click Verify → red error message shown inline
> 3. `grep -ri "posthog\|pluely\.com\|license.*check\|premium.*gate" IMAx/src/ IMAx/backend/` returns no matches

---

## Phase 7: Polish & Cross-Cutting Concerns

Final verification — ensure all build tools pass and the app works end-to-end with auth.

- [x] T034 [P] Run `npx tsc --noEmit` in IMAx/ and fix any TypeScript errors
- [x] T035 [P] Run `npm run build` (Vite) in IMAx/ and fix any build errors
- [x] T036 [P] Run `cargo check` in IMAx/src-tauri/ and fix any Rust compilation errors
- [x] T037 Start `uvicorn backend.main:app` and verify backend/main.py `/health` returns `{"status": "ok"}` with `sqlite.connected: true` and structured log file created
- [x] T038 Execute end-to-end smoke test per quickstart.md: login → configure provider → verify provider (inline status) → send chat in overlay → verify cost log → enable sync → verify sync status → logout → verify redirect to /auth

> **Checkpoint**: All builds pass, app starts, full user journey works end-to-end with authentication.

---

## Dependencies

### Story Completion Order

```
Phase 1 (Setup) ──► Phase 2 (Foundational) ──► Phase 3 (US1: P1) ──► Phase 4 (US2: P2) ──┐
                                               ├──► Phase 5 (US3: P3) ──────────────────────┤──► Phase 7 (Polish)
                                               └──► Phase 6 (US4: P4) ──────────────────────┘
```

- **Phase 2 blocks ALL user stories** — auth middleware, rename, logging must be done first
- **US1 (Phase 3) blocks US2 (Phase 4)** — user_id scoping in DatabaseService must work before sync can use it
- **US3 (Phase 5) depends on US1** (Phase 3) — cost log user_id scoping relies on DatabaseService flow
- **US4 (Phase 6) is independent** — can run after Phase 2, parallel with US1/US2/US3
- **Phase 7 runs last** after all stories complete

### Task-Level Dependencies

| Task | Depends On | Reason |
|------|-----------|--------|
| T005–T011 | T004 | Routers import `get_current_user` from auth_middleware.py |
| T019 | T018 | main.py imports `setup_logging` from logging_service.py |
| T020, T021 | T004 | DatabaseService user_id scoping assumes auth middleware extracts user_id |
| T025 | T020 | SyncService relies on user-scoped DatabaseService methods |
| T029 | T020 | Cost tracker user_id flow established by DatabaseService scoping |

---

## Parallel Opportunities

### Phase 2 — Three independent workstreams (after T004)

```
Stream A (Auth):     T004 → T005, T006, T007, T008, T009, T010, T011 (all [P] after T004)
Stream B (Frontend): T012, T015, T016, T017 (all [P], independent of T004)
Stream C (Backend):  T003, T013, T014, T018 → T019 (T003/T013/T014/T018 are [P]; T019 depends on T018)
```

### Phase 3 — After T020/T021

```
T020 → T021 (same file, sequential)
T022, T023, T024 (all [P], different files — can run parallel with each other AND with T020/T021)
```

### Phase 5 + Phase 6 — Independent of each other

```
US3: T029 → T030, T031 (T030/T031 parallel, both depend on T029)
US4: T032, T033 (parallel, different concerns)
Both phases can run concurrently after Phase 2.
```

### Phase 7 — Build checks parallelizable

```
T034, T035, T036 (all [P], different build tools)
T037 → T038 (sequential — start server before smoke test)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001–T002)
2. Complete Phase 2: Foundational (T003–T019) — CRITICAL, blocks all stories
3. Complete Phase 3: User Story 1 (T020–T024)
4. **STOP and VALIDATE**: Verify auth-scoped offline operation independently
5. Deploy/demo if ready — app is fully functional with auth + offline

### Incremental Delivery

1. Setup + Foundational → Auth works, overlay renamed, logging active (19 tasks)
2. Add User Story 1 → Test independently → **MVP!** (24 tasks cumulative)
3. Add User Story 2 → Test sync with auth → Multi-device support (28 tasks)
4. Add User Story 3 → Test cost tracking with auth → Full analytics (31 tasks)
5. Add User Story 4 → Test pluely fixes → All flaws resolved (33 tasks)
6. Polish → All builds pass, smoke test passes (38 tasks total)

### Key Constraint

Phase 2 (Foundational) is the largest phase (17 tasks) and blocks everything. Within Phase 2, three independent workstreams (Auth, Frontend, Backend) can execute in parallel after T004 is complete. Prioritize T004 first, then fan out.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks — can run in parallel
- [Story] label maps task to specific user story for traceability
- Each user story phase is independently testable after Phase 2 is complete
- No test tasks generated — manual verification per plan.md
- Commit after each task or logical group
- Stop at any checkpoint to validate the current story independently
- Tasks per phase: Setup (2), Foundational (17), US1 (5), US2 (4), US3 (3), US4 (2), Polish (5)
- The DatabaseService is 1116 lines — T020 is a large task; break into sub-steps if needed during execution
- Previous build (T001–T055) is fully committed; this task list builds on that foundation
