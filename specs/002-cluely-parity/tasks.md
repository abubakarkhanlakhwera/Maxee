# Tasks: Cluely Parity — Full Functional Overhaul

**Input**: Design documents from `/specs/002-cluely-parity/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Not requested — no test tasks included.

**Organization**: Tasks grouped by user story with foundational prerequisites extracted. US10 (Window-Label Routing) promoted to Foundational phase because US1, US7, and US9 depend on it. P0 overlay bug fix is the first foundational task. Page removal and WASAPI audio wiring are cross-cutting phases.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2)
- Exact file paths included in all descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project configuration, window config, and Tauri capabilities. Most Cargo.toml deps already present.

- [X] T001 Update main window config in `IMAx/src-tauri/tauri.conf.json` — set width:600, height:54, decorations:false, transparent:true, alwaysOnTop:true, skipTaskbar:true, contentProtected:true, resizable:false, center:true
- [X] T002 Update Tauri capabilities in `IMAx/src-tauri/capabilities/default.json` — add core:window:allow-create, allow-close, allow-hide, allow-show, allow-set-size, allow-set-position, allow-set-focus, allow-set-skip-taskbar, allow-set-content-protected, allow-current-monitor, allow-outer-position, global-shortcut:default; add windows list `["main","overlay","dashboard","capture-overlay-*"]`
- [X] T003 [P] Add modes table to SQLite schema in `IMAx/backend/services/database_service.py` — CREATE TABLE IF NOT EXISTS modes with all columns from data-model.md, add indexes idx_modes_user_id and idx_modes_user_active, add `mode` column to conversations and system_prompts
- [X] T004 [P] Create Supabase migration `IMAx/backend/migrations/005_add_modes_table_supabase.sql` — modes table with UUID type, RLS policies (SELECT/INSERT/UPDATE/DELETE with auth.uid()=user_id), mode columns on conversations + system_prompts
- [X] T005 [P] Verify all Rust dependencies present in `IMAx/src-tauri/Cargo.toml` — confirm tauri-plugin-global-shortcut="2", xcap="0.0.14", wasapi="0.19", image="0.25" exist. Add if missing.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fix P0 overlay bug, establish window-label routing, create Rust commands, remove deprecated pages, seed modes. MUST complete before any user story.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### P0 Overlay Fix (Critical — overlay must appear on Windows)

- [X] T006 Fix overlay window creation in `IMAx/src-tauri/src/lib.rs` — add `.always_on_top(true)` to WebviewWindowBuilder in `create_overlay_window`, increase WebView2 init sleep from 150ms to 300ms on Windows (`#[cfg(target_os = "windows")]`)
- [X] T007 Verify overlay close handler in `IMAx/src-tauri/src/lib.rs` — ensure `on_window_event` intercepts CloseRequested on overlay → calls `window.hide()` + re-shows dashboard window, preventing window destruction

### Rust Window Commands (required by US1, US7)

- [X] T008 Implement `set_window_height` command in `IMAx/src-tauri/src/window.rs` — get `"main"` window, call `set_size(LogicalSize::new(600.0, height as f64))`, register in lib.rs invoke_handler
- [X] T009 Implement `open_dashboard` command in `IMAx/src-tauri/src/window.rs` — create dashboard window via WebviewWindowBuilder (1200×800, content_protected, hide-on-close) or show existing
- [X] T010 Implement `toggle_dashboard` command in `IMAx/src-tauri/src/window.rs` — toggle visibility of dashboard window
- [X] T011 [P] Implement `position_window_top_center` as helper function in `IMAx/src-tauri/src/window.rs` — get primary monitor dimensions, calculate centered x, set position with configurable top offset
- [X] T012 [P] Implement `move_window` command in `IMAx/src-tauri/src/window.rs` — accept optional target parameter (default "main"), support "overlay" label, get current position, add dx/dy offset, set new position

### Rust Shortcut Infrastructure (required by US3)

- [X] T013 Define `RegisteredShortcuts` managed state and `ShortcutsConfig` struct in `IMAx/src-tauri/src/shortcuts.rs` — Mutex<HashMap<String, String>> for shortcut→action mapping
- [X] T014 Implement `update_shortcuts` command in `IMAx/src-tauri/src/shortcuts.rs` — unregister all via `global_shortcut().unregister_all()`, re-register from config, store in RegisteredShortcuts state
- [X] T015 Implement `handle_shortcut_action` dispatch in `IMAx/src-tauri/src/shortcuts.rs` — match action name → emit `shortcut-action` event to frontend with action payload
- [X] T016 [P] Implement `set_app_icon_visibility` command in `IMAx/src-tauri/src/shortcuts.rs` — Windows: `set_skip_taskbar(!visible)`, macOS: `set_activation_policy(Accessory/Regular)`

### Command Registration (depends on T006-T016)

- [X] T017 Update `IMAx/src-tauri/src/lib.rs` — register `RegisteredShortcuts::default()` and `CaptureState::default()` as managed state, register global shortcut plugin with handler calling `shortcuts::handle_shortcut_action`, add all new commands to invoke_handler

### Window-Label Routing (US10 — promoted to foundational)

- [X] T018 Create TypeScript types in `IMAx/src/types/modes.ts` — WindowLabel, Mode, QuickAction, ShortcutBinding, ResponseSettings interfaces per contracts/frontend-events.md
- [X] T019 Refactor `IMAx/src/main.tsx` window-label routing — read label via `__TAURI_INTERNALS__`, branch: `"main"`→OverlayRoot (ThemeProvider+AppProvider only), `"overlay"`→SessionRoot (full providers), `"dashboard"`→DashboardRoot (full providers+Router), `"capture-overlay-*"`→CaptureOverlay (bare). Browser fallback renders OverlayRoot.

### Page Removal (dashboard cleanup)

- [X] T020 [P] Remove Cost Analytics route and sidebar entry — delete `/cost-analytics` from `IMAx/src/routes/index.tsx`, remove sidebar link from dashboard layout
- [X] T021 [P] Remove Audio route and sidebar entry — delete `/audio` from `IMAx/src/routes/index.tsx`, remove sidebar link from dashboard layout
- [X] T022 [P] Remove System Prompts route and sidebar entry — delete `/system-prompts` from `IMAx/src/routes/index.tsx`, remove sidebar link from dashboard layout

### Modes Data Layer (required by US6, shared by US1)

- [X] T023 [P] Create Pydantic models in `IMAx/backend/models/modes.py` — ModeCreate, ModeUpdate, ModeResponse with quick_actions as JSON list per data-model.md
- [X] T024 [P] Implement modes CRUD methods in `IMAx/backend/services/database_service.py` — get_modes, create_mode, update_mode, delete_mode, seed_built_in_modes; all scoped by `WHERE user_id = ?`
- [X] T025 Create modes router in `IMAx/backend/routers/modes.py` — GET/POST/PUT/DELETE /api/modes with Depends(get_current_user), register in `IMAx/backend/main.py`
- [X] T026 Seed built-in modes on first launch in `IMAx/backend/services/database_service.py` — INSERT OR IGNORE Interview, Sales, Student, General modes with quick_actions JSON per data-model.md seed data
- [X] T027 [P] Add `modes` to sync service in `IMAx/backend/services/sync_service.py` — include in SYNCABLE_TABLES, add push/pull handling

**Checkpoint**: P0 fixed. Window routing works. Pages cleaned up. Modes seeded. All Rust commands compiled. Ready for user stories.

---

## Phase 3: User Story 1 — Collapsed-Bar Overlay with Instant AI Chat (Priority: P1) 🎯 MVP

**Goal**: 600×54 collapsed bar at top-center. User types → bar expands → AI response streams in popover → Escape collapses.

**Independent Test**: Launch app → see ~54px bar at top → type question + Enter → window expands to ~600px with streaming AI → press Escape → collapses back to ~54px.

- [X] T028 [US1] Create `OverlayBar` component in `IMAx/src/components/OverlayBar.tsx` — 600×54px container with text input, dashboard button (sparkle icon), drag handle (data-tauri-drag-region), close button; manages isExpanded state
- [X] T029 [US1] Create `OverlayPopover` component in `IMAx/src/components/OverlayPopover.tsx` — Radix Popover anchored to input, renders streaming AI response via useCompletion hook, markdown rendering, close on Escape triggers collapse
- [X] T030 [US1] Create `OverlayApp` wrapper in `IMAx/src/components/OverlayApp.tsx` — ThemeProvider + AppProvider only (no AuthProvider/Router), renders OverlayBar, calls invoke("position_window_top_center") on mount
- [X] T031 [US1] Wire expansion flow in OverlayBar — on Enter: invoke("set_window_height", {height: 600}), set isExpanded=true, open Popover, stream response via POST /api/chat/completions SSE
- [X] T032 [US1] Wire collapse flow in OverlayBar — on Escape/close: dismiss popover, invoke("set_window_height", {height: 54}), set isExpanded=false, clear state if Keep Engaged is off
- [X] T033 [US1] Add inline error + auto-retry in OverlayPopover — on SSE error show "Rate limited. Press Enter to retry" inline, auto-retry after 3s, Enter retries immediately (FR-033)
- [X] T034 [US1] Add browser fallback in OverlayBar — when no Tauri, render as position:fixed element with CSS height transitions instead of invoke("set_window_height")
- [X] T035 [US1] Wire overlay auth — read JWT from shared localStorage (imax_auth_session key, written by dashboard AuthProvider), pass as Authorization header in /api/chat/completions requests. Lightweight token reader, no full AuthProvider.

**Checkpoint**: Core overlay bar works — type, expand, stream, collapse. This is the MVP.

---

## Phase 4: User Story 2 — Keep Engaged Mode (Priority: P1)

**Goal**: Ctrl+K toggles multi-turn conversation. Popover close preserves history when engaged.

**Independent Test**: Ask question → get response → press Ctrl+K → ask follow-up → AI references prior context → close popover → history persists → disable → close → resets.

- [X] T036 [US2] Add Keep Engaged state to OverlayBar in `IMAx/src/components/OverlayBar.tsx` — isKeepEngaged boolean, conversationHistory array, toggle on Ctrl+K keydown or button click, show "Keep Engaged" header + thread badge with message count
- [X] T037 [US2] Implement conversation persistence in OverlayBar — when engaged: preserve history on close, send full history in next request. When off: clear on close.
- [X] T038 [US2] Implement sliding-window truncation in `IMAx/src/hooks/useCompletion.ts` — before sending, if messages > 20, truncate oldest keeping system prompt + last 20 pairs (FR-007)
- [X] T039 [US2] Wire Keep Engaged to shortcut event — listen for shortcut-action with action "toggle_keep_engaged", toggle isKeepEngaged state

**Checkpoint**: Multi-turn conversations work with context preservation.

---

## Phase 5: User Story 3 — Global Keyboard Shortcuts (Priority: P1)

**Goal**: Global shortcuts work from any app. Toggle visibility, focus input, move window, configure custom bindings.

**Independent Test**: Press Ctrl+\ → all windows hide → again → reappear. Ctrl+Shift+I → input focused. Configure custom → old unregistered, new works.

- [X] T040 [US3] Create `useShortcuts` hook in `IMAx/src/hooks/useShortcuts.ts` — load bindings from localStorage (imax_shortcut_bindings), platform defaults (Ctrl for Windows, Cmd for macOS), call invoke("update_shortcuts", {config}) on mount and change
- [X] T041 [US3] Add shortcut-action event listener in `IMAx/src/components/OverlayApp.tsx` — listen for Tauri event, dispatch: toggle_window (show/hide all), focus_input (ref.focus), toggle_keep_engaged, toggle_recording, screenshot, toggle_system_audio
- [X] T042 [US3] Implement toggle-window handler — hide/show main+overlay+dashboard windows via getCurrentWindow().hide()/.show(), no animation delay (FR-016)
- [X] T043 [US3] Implement move-window handlers — on move_window_up/down/left/right call invoke("move_window", {dx, dy}) with ±12px per step
- [X] T044 [US3] Wire Shortcuts settings page in `IMAx/src/pages/shortcuts/index.tsx` — editable table of all bindings, key capture input, save to localStorage, call invoke("update_shortcuts") to re-register, show warning on conflicts

**Checkpoint**: Full keyboard-driven workflow. Toggle, focus, move, reconfigure.

---

## Phase 6: User Story 4 — Comprehensive Stealth Mode (Priority: P2)

**Goal**: Invisible to screen capture. Hidden cursor. Hidden from taskbar. Instant hide via shortcut.

**Independent Test**: Start OBS → IMAx invisible → mouse over overlay → no cursor in recording → taskbar → IMAx hidden.

- [X] T045 [P] [US4] Add invisible cursor CSS class to OverlayBar in `IMAx/src/components/OverlayBar.tsx` — apply cursor:none dynamically via invisibleCursor state, persist in localStorage
- [X] T046 [P] [US4] Wire set_app_icon_visibility to settings — "Hide from taskbar" toggle in Settings, call invoke("set_app_icon_visibility", {visible: false})
- [X] T047 [US4] Add content protection runtime toggle — "Allow screenshots of IMAx" toggle in Settings, call setContentProtected(!allowed) on all windows (FR-017)
- [X] T048 [US4] Verify content_protected on all window creation paths — audit lib.rs (overlay), window.rs (dashboard), capture.rs (exempt). Capture overlay windows must NOT have content_protected per Constitution IX.

**Checkpoint**: Full stealth — invisible to recordings, hidden cursor, hidden taskbar.

---

## Phase 7: User Story 5 — Per-User Supabase Data Sync (Priority: P2)

**Goal**: Login pulls user data from Supabase. Writes enqueued for sync. No cross-user leakage. User access token for RLS.

**Independent Test**: User A creates conversation → logs out → User B logs in → A's data not visible → A on new device → conversation synced.

- [X] T049 [US5] Audit user_id scoping on all SQLite queries in `IMAx/backend/services/database_service.py` — verify every user-data query includes WHERE user_id=?, add missing scoping
- [X] T050 [US5] Implement login-time Supabase data pull in `IMAx/backend/routers/sync.py` — use user access token (NOT service-role key) to fetch all user tables, merge into SQLite with last-write-wins on updated_at
- [X] T051 [US5] Verify sync_queue push for modes table — test create/update/delete mode → check sync_queue entries → verify push to Supabase succeeds with user token
- [X] T052 [P] [US5] Apply Supabase migration for modes table — create table with RLS policies, add mode columns per data-model.md Supabase Migration section

**Checkpoint**: Per-user data isolated and synced. User access token enforces RLS.

---

## Phase 8: User Story 6 — Contextual Mode Quick Actions (Priority: P2)

**Goal**: 4 built-in modes + custom. Each has system prompt + quick action buttons. Mode-specific AI behavior.

**Independent Test**: Select Interview → quick actions show interview options → "STAR my answer" → AI uses STAR → switch to Student → actions change → create custom mode → appears in overlay.

- [X] T053 [P] [US6] Create `useModes` hook in `IMAx/src/hooks/useModes.ts` — fetch from GET /api/modes, store active mode in localStorage (imax_active_mode), provide setActiveMode, getQuickActions, getSystemPrompt
- [X] T054 [P] [US6] Create `QuickActions` component in `IMAx/src/components/QuickActions.tsx` — render buttons from active mode's quick_actions array, Lucide icons, on click dispatch action.prompt as chat query
- [X] T055 [US6] Update `ModeSelector` in `IMAx/src/components/ModeSelector.tsx` — dropdown listing all modes (built-in + custom), active indicator, on select update system prompt via useModes
- [X] T056 [US6] Integrate mode system prompt into chat flow — in OverlayBar, prepend active mode's system prompt to request, pass mode field to /api/chat/completions
- [X] T057 [US6] Add mode management page in `IMAx/src/pages/modes/index.tsx` — list all modes, create custom form (name, description, prompt, quick actions editor), edit/delete. Built-in modes read-only.

**Checkpoint**: Modes fully functional. Built-in + custom modes, quick actions contextual.

---

## Phase 9: User Story 7 — Dashboard as Separate Window (Priority: P3)

**Goal**: Dashboard in separate window. Hides on close (preserves state). Independent from overlay.

**Independent Test**: Click dashboard button → separate window → navigate to Settings → close → reopen → Settings still active.

- [X] T058 [US7] Create `DashboardApp` wrapper in `IMAx/src/components/DashboardApp.tsx` — full provider stack: ThemeProvider→AuthProvider→SessionProvider→AppProvider→BrowserRouter→AppRoutes
- [X] T059 [US7] Wire dashboard button on OverlayBar — on click call invoke("open_dashboard"), dashboard opens independently
- [X] T060 [US7] Verify hide-on-close behavior — ensure WebviewWindowBuilder in window.rs intercepts CloseRequested → hide(), preserving React tree

**Checkpoint**: Dashboard as independent window. State preserved on hide/show.

---

## Phase 10: User Story 8 — Response Settings (Priority: P3)

**Goal**: Response length (short/medium/auto) and language selection modify AI system prompt. Takes effect immediately.

**Independent Test**: Set "Short" + "Spanish" → ask question → 2-4 sentences in Spanish → "Auto" → adapts.

- [X] T061 [P] [US8] Create `useResponseSettings` hook in `IMAx/src/hooks/useResponseSettings.ts` — read/write localStorage (imax_response_settings), defaults: {response_length:"auto", language:"English", auto_scroll:true}
- [X] T062 [P] [US8] Create Responses settings page in `IMAx/src/pages/responses/index.tsx` — length selector (Short/Medium/Auto), language dropdown (30+ options), auto-scroll toggle
- [X] T063 [US8] Wire response settings to system prompt in `IMAx/src/hooks/useCompletion.ts` — prepend length instruction and language instruction per data-model.md ResponseSettings rules
- [X] T064 [US8] Accept response_length and language in `IMAx/backend/routers/chat.py` POST /api/chat/completions — prepend instructions to system prompt server-side

**Checkpoint**: Response settings take effect on next request.

---

## Phase 11: User Story 9 — Screenshot Capture & Context (Priority: P3)

**Goal**: Shortcut triggers multi-monitor capture. Drag selection. Image submitted/attached to AI.

**Independent Test**: Press Ctrl+Shift+S → overlay on all monitors → drag → blue rectangle → release → image captured + submitted/attached.

- [X] T065 [P] [US9] Implement CaptureState and `start_screen_capture` command in `IMAx/src-tauri/src/capture.rs` — xcap::Monitor::all(), capture images, store in HashMap, create transparent overlay window per monitor
- [X] T066 [P] [US9] Implement `capture_selected_area` command in `IMAx/src-tauri/src/capture.rs` — crop stored image by rect, encode PNG→base64, return string. Min 10×10 selection.
- [X] T067 [P] [US9] Implement `close_overlay_window` command in `IMAx/src-tauri/src/capture.rs` — destroy capture overlay by label, clean CaptureState entry. Register all capture commands in lib.rs.
- [X] T068 [US9] Create `CaptureOverlay` selection UI in `IMAx/src/components/CaptureOverlay.tsx` — semi-transparent surface, crosshair cursor, mousedown/move/up for drag, blue-bordered rectangle, emit coordinates on release, Escape cancels
- [X] T069 [US9] Wire capture result to overlay — shortcut triggers start_screen_capture → user selects → capture_selected_area returns base64 → close overlays → auto-submit with prompt or attach as file

**Checkpoint**: Screenshot capture works across multiple monitors.

---

## Phase 12: System Audio Wiring (Cross-cutting — US1 + US3 + US6)

**Purpose**: Wire existing WASAPI loopback audio capture (fully implemented in speaker/ module) to overlay Transcript tab.

- [X] T070 Create `TranscriptPanel` component in `IMAx/src/components/TranscriptPanel.tsx` — display real-time transcription text from useSystemAudio hook, auto-scroll, speaker label + timestamp per utterance
- [X] T071 Add Transcript tab to SessionApp overlay in `IMAx/src/pages/app/index.tsx` — Chat/Transcript tab switcher, render TranscriptPanel when active, wire useSystemAudio output
- [X] T072 Add system audio toggle to OverlayBar in `IMAx/src/components/OverlayBar.tsx` — mic/speaker icon, on click invoke("start_speaker_capture")/invoke("stop_speaker_capture"), active indicator
- [X] T073 Wire toggle_system_audio shortcut in `IMAx/src/hooks/useApp.ts` — on shortcut event toggle system audio capture via useSystemAudio hook

**Checkpoint**: WASAPI loopback audio captured and displayed in real-time in overlay Transcript tab.

---

## Phase 13: Backend Sidecar Resilience (Cross-cutting — FR-034)

**Purpose**: Auto-detect backend crash, auto-restart sidecar, show offline indicator.

- [X] T074 Add backend health check and auto-restart in `IMAx/src-tauri/src/lib.rs` — spawn health check task on setup, ping localhost:8000/health every 5s, if sidecar exited restart (max 3 retries, 5s interval), emit "backend-status" event
- [X] T075 Add backend offline indicator to OverlayBar in `IMAx/src/components/OverlayBar.tsx` — listen for "backend-status" event, show non-blocking "Backend offline" banner, disable submit, auto-dismiss on recovery

**Checkpoint**: Backend crash recovery with auto-restart and user notification.

---

## Phase 14: Polish & Cross-Cutting Concerns

**Purpose**: Quality, integration, edge cases, build verification.

- [X] T076 [P] Add auto-scroll during SSE streaming in OverlayPopover — scroll to latest during stream, pause when user scrolls up, resume at bottom
- [X] T077 [P] Handle edge case — mode switch during Keep Engaged — update system prompt to new mode, preserve conversation history
- [X] T078 [P] Handle edge case — shortcut conflict detection in Shortcuts settings — detect duplicate bindings, show warning badge, prevent double-registration
- [X] T079 Add offline indicator to overlay — subtle badge when network unavailable, skip Supabase sync gracefully
- [X] T080 Run `npx tsc --noEmit` — verify zero TypeScript errors (Constitution XIII build verification)
- [X] T081 Run `cargo build` in `IMAx/src-tauri/` — verify Rust compilation with all modules
- [X] T082 Run `uvicorn backend.main:app` — verify Python backend starts without exceptions
- [X] T083 Run quickstart.md validation — execute all steps, verify overlay appears on Windows with always_on_top
- [X] T084 Hotfix image message normalization in `IMAx/backend/services/ai_service.py` — flatten attached image/file payloads to plain text for Groq text-only models while preserving multimodal blocks for vision-capable models, preventing `messages[n].content must be a string` errors
- [X] T085 Add model specification tags in Dev Space selector in `IMAx/src/pages/dev/components/ai-configs/Providers.tsx` and `IMAx/src/config/model-options.constants.ts` — prepend inferred tags like `(fast, vision, reasoning, search)` before model labels in the dropdown

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 — BLOCKS all user stories
- **US1 (Phase 3)**: Depends on Phase 2 (window commands, window-label routing) — MVP target
- **US2 (Phase 4)**: Depends on Phase 3 (needs OverlayBar component)
- **US3 (Phase 5)**: Depends on Phase 2 (shortcut infrastructure) — can parallel with US1
- **US4 (Phase 6)**: Depends on Phase 2 — can parallel with US1-US3
- **US5 (Phase 7)**: Depends on Phase 2 — can parallel with US1-US4
- **US6 (Phase 8)**: Depends on Phase 2 + Phase 3 (needs overlay for mode selector UI)
- **US7 (Phase 9)**: Depends on Phase 2 (open_dashboard, window-label routing) — can parallel with US1
- **US8 (Phase 10)**: Depends on Phase 3 (needs useCompletion chat flow)
- **US9 (Phase 11)**: Depends on Phase 2 (window-label routing for capture overlay) — can parallel with US1
- **Audio (Phase 12)**: Depends on Phase 3 (overlay) + Phase 5 (shortcuts)
- **Sidecar (Phase 13)**: Depends on Phase 2 — can parallel with stories
- **Polish (Phase 14)**: Depends on all desired phases

### User Story Dependencies

- **US1 (P1)**: Foundational → US1 (MVP standalone)
- **US2 (P1)**: Foundational → US1 → US2 (needs OverlayBar)
- **US3 (P1)**: Foundational → US3 (parallel with US1)
- **US4 (P2)**: Foundational → US4 (parallel with US1-US3)
- **US5 (P2)**: Foundational → US5 (parallel with US1-US4)
- **US6 (P2)**: Foundational + US1 → US6 (needs overlay for mode selector)
- **US7 (P3)**: Foundational → US7 (parallel with US1)
- **US8 (P3)**: US1 → US8 (needs chat flow)
- **US9 (P3)**: Foundational → US9 (parallel with US1)
- **US10**: Promoted to Foundational (T018-T019) — not a separate phase

### Within Each User Story

- Types/models before hooks/services
- Rust commands before frontend invoke() calls
- Core component before integration wiring
- Story complete and testable before moving to next

### Parallel Opportunities

After Phase 2 completes:
- **Parallel stream A**: US1 → US2 → US8 (sequential, overlay-dependent)
- **Parallel stream B**: US3 (shortcuts, independent)
- **Parallel stream C**: US4 (stealth, independent)
- **Parallel stream D**: US5 (sync, independent)
- **Parallel stream E**: US7 (dashboard window, independent)
- **Parallel stream F**: US9 (screenshot, independent)
- After US1 completes: US6 (modes UI), Audio wiring
- After all stories: Polish

---

## Parallel Example: After Phase 2 Completion

```
# Stream A (P1 — MVP path):
US1: T028 → T029 → T030 → T031 → T032 → T033 → T034 → T035
 └─→ US2: T036 → T037 → T038 → T039
     └─→ US8: T061 ∥ T062 → T063 → T064

# Stream B (P1 — independent):
US3: T040 → T041 → T042 → T043 → T044

# Stream C (P2 — independent):
US4: T045 ∥ T046 → T047 → T048
US5: T049 → T050 → T051 ∥ T052

# Stream D (P2 — after US1):
US6: T053 ∥ T054 → T055 → T056 → T057

# Stream E (P3 — independent):
US7: T058 → T059 → T060
US9: T065 ∥ T066 ∥ T067 → T068 → T069
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001-T005)
2. Complete Phase 2: Foundational (T006-T027) — P0 fix + routing + pages + modes
3. Complete Phase 3: US1 Collapsed-Bar Overlay (T028-T035)
4. **STOP and VALIDATE**: Launch → 54px bar → type → expand → stream → Escape → collapse
5. This alone delivers the core Cluely-like experience

### Incremental Delivery

1. Setup + Foundational → P0 fixed, pages cleaned, modes seeded
2. US1 (Collapsed Bar) → **MVP** ✓
3. US2 (Keep Engaged) → Multi-turn conversations ✓
4. US3 (Shortcuts) → Keyboard-first workflow ✓
5. US6 (Modes) → Mode-specific quick actions ✓
6. US4 (Stealth) + US5 (Sync) → Full stealth + cross-device ✓
7. US7-US9 + Audio + Sidecar → Complete feature ✓
8. Polish → Build verification, edge cases ✓

Each increment adds value without breaking previous stories.

---

## Notes

- Total tasks: **83** (T001-T083)
- Phase 1 Setup: 5 tasks
- Phase 2 Foundational: 22 tasks (including P0 fix, page removal, modes data layer)
- US1 Collapsed-Bar: 8 tasks
- US2 Keep Engaged: 4 tasks
- US3 Shortcuts: 5 tasks
- US4 Stealth: 4 tasks
- US5 Sync: 4 tasks
- US6 Modes: 5 tasks
- US7 Dashboard: 3 tasks
- US8 Response Settings: 4 tasks
- US9 Screenshot: 5 tasks
- Audio Wiring: 4 tasks
- Sidecar Resilience: 2 tasks
- Polish: 8 tasks
- Parallel tasks: 26 tasks marked [P]
- US10 (Window-Label Routing) absorbed into Foundational phase (T018-T019)
- WASAPI audio capture fully implemented in speaker/ module — only UI wiring needed
- All Cargo.toml/package.json dependencies already present
- Pluely codebase at `pluely/src-tauri/src/` is read-only reference
