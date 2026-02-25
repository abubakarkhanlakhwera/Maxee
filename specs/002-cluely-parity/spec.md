# Feature Specification: Cluely Parity — Full Functional Overhaul

**Feature Branch**: `002-cluely-parity`  
**Created**: 2026-02-24  
**Status**: Draft  
**Input**: User description: "Make IMAx fully functional like Cluely — collapsed bar overlay, global shortcuts, stealth mode, per-user Supabase sync, interview and sales modes. Fix the 'Start IMAx' button to open a real chat session. Design UI/UX perfectly. Optimize for interview and sales use cases with full stealth (no screenshot/screen recording)."

## Clarifications

### Session 2026-02-24

- Q: How should the system handle context window overflow when conversation mode accumulates 50+ messages? → A: Sliding window — truncate to last N messages (e.g., last 20) to fit within the model's context limit.
- Q: How should API keys be handled when syncing to Supabase for multi-device access? → A: Don't sync keys — API keys are device-local only (stored in SQLite). Users must re-enter keys on each new device.
- Q: How should the overlay communicate and recover from AI provider errors during a live session? → A: Inline error + retry — show a brief error message inline in the popover (e.g., "Rate limited. Press Enter to retry") with automatic retry after 3 seconds.
- Q: What is the canonical term for the multi-turn conversation toggle: "Keep Engaged" or "Conversation Mode"? → A: Keep Engaged. Additionally, IMAx targets many use cases beyond interview and sales — including students, lectures, student-professor interactions, and more. Modes must be extensible.

### Session 2026-02-26

- Q: What fields should each quick action entry contain? → A: `{ label, prompt }` — button text + AI prompt template. Minimal and sufficient for all use cases.
- Q: What should happen when the backend sidecar is unreachable or crashes? → A: Non-blocking "Backend offline" indicator on overlay + auto-restart sidecar (max 3 retries, 5s interval).
- Q: What is the canonical window-label mapping? → A: `main` = thin collapsed bar (54px), `overlay` = expanded session/chat window, `dashboard` = separate dashboard window. Three distinct Tauri windows.
- Q: What should the bar position behavior be across app restarts? → A: Always reset to top-center on launch. Drag/arrow repositioning is session-only (not persisted).
- Q: Should sync push operations use the user's access token (RLS-enforced) or the service-role key? → A: Always use user access token for all sync push/pull (RLS enforced). Service-role key for admin tasks only.
- Q: How should the overlay session window behave in relation to the main bar? → A: Independent always-on-top draggable window. Defaults to centered below main bar on first open, freely repositionable to any screen position. Main bar stays fixed at top-center.
- Q: Which dashboard pages should be removed? → A: Remove Cost Analytics, Audio, and System Prompts pages from the dashboard sidebar and routes. Modes subsume system prompts; cost tracking remains in the backend but loses its dedicated page; audio settings are subsumed by the overlay's transcript tab.
- Q: How should system audio capture work? → A: Capture system audio via WASAPI loopback (Windows) before it reaches the output device—identical to Cluely. The captured audio is transcribed in real-time and displayed in the overlay Transcript tab. The user never configures audio devices; the app auto-detects the default output device.
- Q: What is the #1 priority bug? → A: Pressing "Start IMAx" on the dashboard MUST open the overlay session window. Currently it does not appear on Windows.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Collapsed-Bar Overlay with Instant AI Chat (Priority: P1)

A user launches IMAx and sees a thin, unobtrusive bar pinned to the top-center of the screen (approximately 600×54 pixels). The bar contains only a text input field and a few small control buttons (open dashboard, drag handle, close). The user types a question and presses Enter. The bar smoothly expands downward to roughly 600 pixels tall, revealing a popover with the AI response streaming in real-time. When the user closes the popover or presses Escape, the bar collapses back to 54 pixels. The entire interaction feels like a built-in OS utility, not a separate application.

**Why this priority**: This is the core UX paradigm shift. The current 620×520 fixed overlay window is the single biggest departure from Cluely's design. Without the collapsed-bar pattern, the app looks like a separate window rather than an ambient assistant. Every other feature (shortcuts, stealth, modes) builds on top of this interaction surface.

**Independent Test**: Launch the Tauri app. Verify the main window is a ~54px bar at the top-center. Type a question and press Enter. Verify the window expands to ~600px with the AI response streaming. Press Escape. Verify the window collapses back to ~54px.

**Acceptance Scenarios**:

1. **Given** the app is launched and the user is authenticated, **When** the main window appears, **Then** it is a decorationless, transparent, skip-taskbar, content-protected bar approximately 600px wide and 54px tall, positioned at the top-center of the primary monitor.
2. **Given** the collapsed bar is visible, **When** the user types a question and presses Enter, **Then** the window expands to approximately 600px height, a popover appears with the AI response streaming in real-time using the user's selected provider and model.
3. **Given** the response popover is open and streaming is complete, **When** the user presses Escape or clicks the close button on the popover, **Then** the window collapses back to approximately 54px height and the popover is dismissed.
4. **Given** the bar is visible, **When** the user clicks the dashboard button (sparkle/grid icon), **Then** the separate dashboard window opens (or shows if already created).
5. **Given** the app is running in a browser (development mode without Tauri), **When** the app loads, **Then** a fallback floating panel is rendered as a fixed-position element in the browser viewport with equivalent functionality.

---

### User Story 2 — Keep Engaged Mode (Priority: P1)

During an interview, sales call, lecture, or study session, the user needs to ask multiple follow-up questions without losing context. The user presses Ctrl+K (or Cmd+K on macOS) to toggle "Keep Engaged" mode on the overlay. Now, when the popover closes, the conversation history is preserved. The next question the user types is sent along with previous messages, enabling multi-turn dialogue. The popover header changes to "Keep Engaged" and shows a thread indicator badge with the message count. When the user disables Keep Engaged mode, the next popover dismissal resets the conversation.

**Why this priority**: Multi-turn conversation is essential for interview coaching (follow-up on STAR answers), sales assistance (ongoing objection handling), lecture comprehension (building on explanations), and study sessions (progressive deepening). Single-response mode alone is insufficient for real-time assistance during extended conversations across all use cases.

**Independent Test**: Open the overlay, type a question, get a response. Press Ctrl+K to enable Keep Engaged mode. Ask a follow-up question. Verify the AI response references context from the first question. Close the popover. Verify the conversation persists. Disable Keep Engaged mode. Verify the next close resets the conversation.

**Acceptance Scenarios**:

1. **Given** the overlay is in default (single-response) mode, **When** the popover closes and the user is not loading, **Then** the conversation state is reset (input cleared, history cleared, response cleared).
2. **Given** the user presses Ctrl+K (or Cmd+K), **When** the Keep Engaged toggle activates, **Then** the popover header shows "Keep Engaged", a thread badge shows the message count, and closing the popover does NOT reset the conversation.
3. **Given** Keep Engaged mode is active with 3 prior messages, **When** the user submits a new question, **Then** all 3 prior messages are included in the AI request as message history, and the AI response demonstrates contextual awareness.
4. **Given** Keep Engaged mode is active, **When** the user disables it and then closes the popover, **Then** the conversation resets on the next popover close.

---

### User Story 3 — Global Keyboard Shortcuts (Priority: P1)

During a screen-shared interview, the user cannot click any visible UI. They press Ctrl+\ to instantly hide all IMAx windows. The interviewer's screen recording shows nothing. When safe, the user presses Ctrl+\ again to show the overlay. They press Ctrl+Shift+I to focus the input field. They type a question using only the keyboard, get the AI's guidance, and press Escape to collapse the bar — all without ever touching the mouse.

**Why this priority**: Global shortcuts are a non-negotiable stealth requirement. During interviews and sales calls, mouse interaction with a visible overlay can be detected on screen share. Every critical action must be keyboard-triggerable.

**Independent Test**: With the Tauri app running, press the toggle-window shortcut. Verify all IMAx windows disappear instantly. Press again. Verify they reappear. Press focus-input shortcut. Verify the overlay input field is focused. Configure custom shortcuts in settings. Verify old shortcuts are unregistered and new ones work.

**Acceptance Scenarios**:

1. **Given** the app is running with an overlay visible on screen, **When** the user presses Ctrl+\ (Windows/Linux) or Cmd+\ (macOS), **Then** all IMAx windows disappear instantly with no animation delay.
2. **Given** all windows are hidden, **When** the user presses Ctrl+\ again, **Then** the overlay reappears and the input field receives focus automatically.
3. **Given** the overlay is visible but not focused, **When** the user presses Ctrl+Shift+I, **Then** the overlay input field receives keyboard focus.
4. **Given** the dashboard is open, **When** the user presses Ctrl+Shift+D, **Then** the dashboard window hides. Pressing it again shows the dashboard.
5. **Given** the user navigates to Shortcuts settings and changes the toggle-window shortcut to Ctrl+`, **When** they confirm the change, **Then** the old shortcut (Ctrl+\) stops working and the new one (Ctrl+`) toggles visibility.
6. **Given** the overlay is visible, **When** the user presses Ctrl+Arrow keys, **Then** the overlay window moves in the corresponding direction by approximately 12 pixels per step at a smooth rate.

---

### User Story 4 — Comprehensive Stealth Mode (Priority: P2)

A user is on a video call with screen sharing active. They have IMAx running with content protection enabled (all windows invisible to screen capture). The user's mouse cursor does not appear to interact with the overlay because invisible cursor mode is active — the OS cursor is hidden over the overlay area. The app icon is hidden from the taskbar so even Alt+Tab or task switcher shows nothing. If someone asks to share their full screen, the user presses a single hotkey and all IMAx windows vanish instantly.

**Why this priority**: Stealth is the second most critical capability after the core chat flow. Without comprehensive stealth, the entire interview/sales use case falls apart. Content protection alone is not enough — cursor interaction, taskbar presence, and quick-hide must all be covered.

**Independent Test**: Start a screen recording (e.g., OBS). Open IMAx. Verify the overlay and dashboard are invisible in the recording. Move the mouse over the overlay. Verify no cursor appears in the recording. Check the taskbar. Verify the IMAx icon is hidden when stealth mode is enabled. Press the toggle-window shortcut. Verify windows vanish immediately.

**Acceptance Scenarios**:

1. **Given** content protection is enabled (default), **When** a screen recording application captures the screen, **Then** all IMAx windows appear as black or transparent rectangles (invisible content) in the recording.
2. **Given** invisible cursor mode is enabled (default), **When** the user moves the mouse over the overlay window, **Then** the OS cursor is hidden (replaced by CSS `cursor: none`) and no cursor interaction is visible in screen recordings.
3. **Given** app icon stealth mode is enabled in settings, **When** the user opens the taskbar/task switcher (Alt+Tab on Windows), **Then** IMAx does not appear in the list.
4. **Given** the user has IMAx running with all stealth features active, **When** they start a Zoom/Teams/Meet screen share, **Then** no trace of IMAx is visible to other call participants.
5. **Given** the user wants to take their own screenshot of IMAx content, **When** they temporarily disable content protection via a setting, **Then** the window content becomes screen-capturable until re-enabled.

---

### User Story 5 — Per-User Supabase Data Sync (Priority: P2)

A user logs in on their work laptop with their email. They have 15 conversations, 3 custom system prompts, and 2 configured AI providers from their home machine. After login, the app pulls their Supabase data and merges it into the local SQLite database. They can now see all their conversations, prompts, and provider configs. When they create a new conversation, it is saved locally and also enqueued for sync to Supabase. Later, on their home machine, the new conversation appears automatically.

**Why this priority**: Per-user data isolation and sync is essential for multi-device usage. The current issue where the database is not pulling data from Supabase per user must be fixed — without it, users lose their data when switching devices and potentially see other users' data.

**Independent Test**: Log in as User A. Create a conversation. Log out. Log in as User B. Verify User A's conversations are not visible. Log back in as User A. Verify the conversation is present. Install on a second machine. Log in as User A. Verify the conversation synced from the first machine.

**Acceptance Scenarios**:

1. **Given** User A logs in for the first time on a new device, **When** authentication succeeds, **Then** the app pulls all of User A's data from Supabase (conversations, system prompts, provider configs, settings) and stores it in the local SQLite database.
2. **Given** User A has local data and goes offline, **When** they create a new conversation, **Then** it is stored locally with their user_id and enqueued in the sync_queue table for later push.
3. **Given** the user comes back online, **When** the sync service detects connectivity, **Then** all pending sync_queue items are pushed to Supabase within 30 seconds.
4. **Given** User A's data exists on Supabase, **When** User B logs in on the same device, **Then** User B sees only their own data. User A's local data is not accessible to User B.
5. **Given** a data conflict exists (same entity modified on two devices), **When** sync merges the records, **Then** the record with the later `updated_at` timestamp wins (last-write-wins strategy).

---

### User Story 6 — Contextual Mode Quick Actions (Priority: P2)

IMAx serves many use cases: job interviews, sales calls, student lectures, study sessions, professor office hours, and more. A user starts IMAx before a job interview and selects "Interview" mode from the overlay's mode selector. The system prompt is automatically set to an interview coaching template (STAR method guidance, response structuring). The quick actions in the overlay change to interview-specific actions: "What should I say?", "STAR my answer", "Follow-up questions", "Recap this topic".

A student attending a lecture switches to "Student" mode. Quick actions change to "Explain this concept", "Give me examples", "Quiz me", "Summarize so far". The AI acts as a real-time study companion, helping the student understand complex material as it's presented.

During a sales call, the user switches to "Sales" mode. Quick actions change to "Handle objection", "Competitive positioning", "Pricing guidance", "Meeting recap". The user presses "Handle objection" and the AI provides counter-arguments tailored to the conversation context.

The mode system is extensible — users can create custom modes with their own system prompts and quick actions from the dashboard.

**Why this priority**: Mode-specific coaching with contextual quick actions is IMAx's primary differentiator. Generic chat is commodity; real-time contextual assistance with purpose-built actions across diverse use cases (interviews, sales, education, lectures) is the core value proposition.

**Independent Test**: Select Interview mode. Verify the system prompt changes to an interview template. Verify quick actions display interview-specific options. Press a quick action. Verify the AI response follows the expected coaching format. Switch to Student mode. Verify quick actions change to education-specific options. Switch to Sales mode. Verify everything changes to sales-specific content. Create a custom mode from the dashboard and verify it appears in the overlay selector.

**Acceptance Scenarios**:

1. **Given** the user selects "Interview" mode from the overlay mode selector, **When** the mode activates, **Then** the system prompt is set to an interview coaching template, and the quick action buttons display interview-specific options.
2. **Given** interview mode is active, **When** the user presses "STAR my answer", **Then** the AI generates a structured Situation-Task-Action-Result response framework using the current conversation context.
3. **Given** the user selects "Student" mode, **When** the mode activates, **Then** the system prompt changes to a study/lecture companion template, and quick actions become education-specific ("Explain this concept", "Give me examples", "Quiz me", "Summarize so far").
4. **Given** the user selects "Sales" mode, **When** the mode activates, **Then** the system prompt changes to a sales assistance template, and quick actions become sales-specific.
5. **Given** sales mode is active and the conversation contains a prospect objection, **When** the user presses "Handle objection", **Then** the AI provides counter-arguments and reframing suggestions specific to the objection mentioned.
6. **Given** any mode is active, **When** the user presses "Recap", **Then** the AI generates a summary of the conversation so far, formatted appropriately for the active mode (interview debrief vs. lecture notes vs. sales meeting notes).
7. **Given** the user creates a custom mode in the dashboard with a custom system prompt and quick actions, **When** they select it from the overlay, **Then** the custom mode's prompt and actions are applied.

---

### User Story 7 — Dashboard as Separate Window (Priority: P3)

The user clicks the dashboard icon on the overlay bar. A separate, full-size window opens showing the dashboard with navigation (Chats, System Prompts, Settings, Responses, Shortcuts, Cost Analytics, API Keys, Traces, Profile). When the user closes the dashboard, it hides instead of destroying — reopening it is instant because the React state is preserved. The dashboard and overlay are independent windows that can be positioned on different monitors.

**Why this priority**: Dashboard-as-separate-window prevents the overlay from navigating away from the chat interface. It also enables multi-monitor setups where the overlay is on the primary monitor and the dashboard is on a secondary monitor.

**Independent Test**: Click the dashboard button on the overlay. Verify a separate window opens. Navigate to Settings. Close the dashboard. Click the dashboard button again. Verify Settings is still the active page (state preserved). Verify the overlay continues functioning independently.

**Acceptance Scenarios**:

1. **Given** the overlay bar is visible, **When** the user clicks the dashboard button, **Then** a separate window opens (or shows if already created) with standard decorations, approximately 1200×800 pixels.
2. **Given** the dashboard window is open, **When** the user clicks the close button (X), **Then** the dashboard hides but is not destroyed. The React component tree remains mounted.
3. **Given** the dashboard was previously hidden, **When** the user clicks the dashboard button again, **Then** the dashboard shows instantly with its previous state preserved (same page, same scroll position).
4. **Given** both overlay and dashboard are open, **When** the user interacts with the overlay chat, **Then** the dashboard is not affected (no focus stealing, no state interference).

---

### User Story 8 — Response Settings (Priority: P3)

A user navigates to the Responses settings page in the dashboard. They set response length to "Short" (2-4 sentences) for quick answers during interviews. They set the language to "Spanish" because they are interviewing for a Spanish-speaking role. Now, every AI response from any provider is short and in Spanish. The user later switches to "Auto" length for more nuanced answers during prep.

**Why this priority**: Response settings are important for tuning AI behavior to the context but are not blocking for core functionality. The AI works without them — they are quality-of-life improvements.

**Independent Test**: Navigate to Responses settings. Set length to "Short" and language to "Spanish". Ask a question in the overlay. Verify the response is 2-4 sentences in Spanish. Change length to "Auto". Ask another question. Verify the response length adapts to complexity.

**Acceptance Scenarios**:

1. **Given** the user sets response length to "Short" in settings, **When** they submit a question through the overlay, **Then** the AI response is constrained to 2-4 sentences.
2. **Given** the user sets response length to "Medium", **When** they submit a question, **Then** the response is 1-2 paragraphs (4-8 sentences).
3. **Given** the user sets response length to "Auto" (default), **When** they submit a simple question, **Then** the response is brief. **When** they submit a complex question, **Then** the response is comprehensive.
4. **Given** the user selects "Spanish" as the response language, **When** they submit a question in English, **Then** the AI response is in Spanish.
5. **Given** auto-scroll is enabled (default), **When** a response is streaming, **Then** the popover automatically scrolls to show the latest content. **When** the user manually scrolls up during streaming, **Then** auto-scroll pauses until the user scrolls back to the bottom.

---

### User Story 9 — Screenshot Capture & Context (Priority: P3)

During an interview, the user sees a coding question on screen. They press Ctrl+Shift+S to trigger screenshot mode. A semi-transparent overlay appears over each monitor with a crosshair cursor. The user clicks and drags to select the region containing the code question. The selected area is captured, encoded, and either automatically submitted to the AI with a prompt ("Analyze this and help me solve it"), or attached as a file for the user to add their own prompt.

**Why this priority**: Screenshot capture enables the AI to see what the user sees, which is critical for coding interviews, whiteboard discussions, and sales demos. However, the text-based chat is functional without it.

**Independent Test**: Press the screenshot shortcut. Verify capture overlay appears on all monitors. Click and drag to select a region. Verify the selection appears as a blue-bordered rectangle. Release the mouse. Verify the selected area is captured and either auto-submitted or attached to the input.

**Acceptance Scenarios**:

1. **Given** the user presses the screenshot shortcut, **When** the capture overlay appears, **Then** a semi-transparent overlay covers each connected monitor with a crosshair cursor.
2. **Given** the capture overlay is visible, **When** the user clicks and drags to select a region (minimum 10×10 pixels), **Then** a blue-bordered rectangle indicates the selection area.
3. **Given** a valid selection is made and processing mode is "Auto", **When** the user releases the mouse, **Then** the screenshot is captured, encoded, and submitted to the AI with the configured auto-prompt.
4. **Given** a valid selection is made and processing mode is "Manual", **When** the user releases the mouse, **Then** the screenshot is added to the overlay's attached files for the user to submit with a custom prompt.
5. **Given** the capture overlay is visible, **When** the user presses Escape, **Then** the capture is cancelled and the overlay closes.

---

### User Story 10 — Window-Label Routing (Priority: P3)

The app uses Tauri's multi-window system with different React component trees based on the window label. The `main` window (label: `"main"`) renders only the collapsed overlay bar component with minimal provider wrapping. The `overlay` window (label: `"overlay"`) renders the session/chat app with full providers for AI interaction. The `dashboard` window (label: `"dashboard"`) renders the full authenticated app with routing, navigation, and all dashboard pages. Capture overlay windows (labelled `capture-overlay-N`) render a bare selection component with no providers or routing.

**Why this priority**: Window-label routing is an architectural requirement that supports all other features. It ensures each window renders only what it needs, preventing unnecessary provider initialization and reducing memory footprint.

**Independent Test**: Build the Tauri app. Verify the main window shows only the overlay bar. Open the dashboard. Verify it shows the full dashboard with navigation. Trigger a screenshot. Verify the capture overlay is a bare selection surface. Verify no auth errors occur in capture overlay windows.

**Acceptance Scenarios**:

1. **Given** the app launches, **When** `main.tsx` reads the current window label as `"main"`, **Then** it renders only the overlay bar component with `ThemeProvider` and `AppProvider` (no full router, no `DashboardLayout`).
2. **Given** the dashboard window opens with label `"dashboard"`, **When** `main.tsx` reads the label, **Then** it renders the full dashboard app tree with `AuthProvider`, `SessionProvider`, `AppProvider`, and `BrowserRouter`.
3. **Given** a capture overlay window opens with label `"capture-overlay-0"`, **When** `main.tsx` reads the label, **Then** it renders only the bare `<Overlay>` component with no providers, no router, and no auth checks.

---

### Edge Cases

- What happens when the user submits a question while the AI is still streaming a previous response? The current request is aborted and the new one begins.
- What happens when the Tauri window manager fails to resize the overlay? The popover still renders at full height, but the window chrome may clip content. A fallback maximum height constraint prevents overflow.
- What happens when the user's Supabase session expires during a sync push? The sync service retries with a refreshed token. If refresh fails, the item remains in sync_queue for next successful auth.
- What happens when the user configures a shortcut that conflicts with a system-level shortcut? The registration fails silently and the previous shortcut remains active. The settings page shows a warning badge on the conflicting shortcut.
- What happens when the user switches modes while Keep Engaged mode is active? The system prompt changes to the new mode's template, but the conversation history is preserved. The AI now responds in the context of the new mode.
- What happens when Keep Engaged mode accumulates enough messages to exceed the model's context window? The system applies sliding-window truncation, retaining the most recent N messages (e.g., last 20) and discarding older ones. The user is not interrupted; truncation happens silently before each request.
- What happens when the overlay loses focus while typing? The input content is preserved. Pressing the focus-input shortcut returns focus to the input with the cursor at the end.
- What happens on app launch if the user has no internet? The app works fully offline with local SQLite data. Supabase sync is skipped until connectivity returns. The user sees a subtle offline indicator.
- What happens when the user drags the overlay session window to another monitor? The overlay stays at the dragged position. It is an independent always-on-top window that can be placed on any connected monitor. Closing (hiding) and re-opening preserves the last position within the same session.
- What happens when the user drags the overlay bar to a position and then restarts the app? The overlay always resets to top-center of the primary monitor on launch. Drag and Ctrl+Arrow repositioning is session-only and not persisted across restarts.
- What happens when a user logs in on a new device and has no API keys configured? The app shows a setup prompt directing the user to the API Keys settings page. Chat features are disabled until at least one provider is configured.
- What happens when the AI provider returns a rate limit or server error during a live interview? The popover displays an inline error message (e.g., "Rate limited. Retrying in 3s...") and automatically retries after 3 seconds. The user can press Enter to retry immediately. No modal dialogs appear.
- What happens when the FastAPI backend sidecar crashes or is unreachable? The overlay displays a non-blocking "Backend offline" indicator. The Tauri app auto-retries the health endpoint every 5 seconds and, if the sidecar process exited, attempts to restart it automatically (max 3 restart attempts). Chat features are disabled until the backend recovers.

## Requirements *(mandatory)*

### Functional Requirements

**Overlay & Window Architecture**:

- **FR-001**: The `main` Tauri window MUST be a decorationless, transparent, always-on-top, skip-taskbar, content-protected bar measuring approximately 600×54 pixels, positioned at the top-center of the primary monitor. This is the thin collapsed bar with input + controls.
- **FR-002**: The system MUST provide a `set_window_height` Tauri command that resizes the `main` window height while keeping width fixed at 600 pixels.
- **FR-003**: When the user submits a query from the `main` bar, the system MUST open (or show) the `overlay` window — a separate Tauri window displaying the streaming AI response in a session/chat interface.
- **FR-003b**: The `overlay` window MUST be always-on-top, freely draggable (via `data-tauri-drag-region` grip handle), and independently positioned from the `main` bar. On first open it MUST default to centered horizontally below the `main` bar. The user can drag it to any position on any connected monitor. The `main` bar stays fixed at top-center.
- **FR-004**: When the user presses Escape or clicks the close button on the `overlay` window, the `overlay` window MUST hide (not destroy) and focus returns to the `main` bar.
- **FR-005**: The `main.tsx` entry point MUST inspect `getCurrentWindow().label` and render the appropriate component tree per window label: `"main"` → collapsed overlay bar, `"overlay"` → session/chat app (SessionRoot), `"dashboard"` → full dashboard app, `"capture-overlay-*"` → bare capture overlay.
- **FR-006**: The dashboard MUST be a separate Tauri window opened on demand via `invoke("open_dashboard")`, hidden on close (not destroyed), with standard decorations and approximately 1200×800 dimensions.
- **FR-007**: The system MUST support a "Keep Engaged" toggle (Ctrl+K / Cmd+K) that preserves conversation history across popover open/close cycles. When accumulated messages exceed the model's context window, the system MUST apply sliding-window truncation (retaining the most recent N messages) to stay within the token limit.

**Global Shortcuts**:

- **FR-008**: The system MUST register global keyboard shortcuts via `tauri_plugin_global_shortcut` with a centralized Rust handler.
- **FR-009**: The following shortcut actions MUST be supported: toggle overlay visibility, toggle dashboard, focus input, move overlay (arrow keys with modifier), start/stop audio recording, trigger screenshot, toggle system audio capture.
- **FR-010**: Shortcut bindings MUST be user-configurable via a Shortcuts settings page and stored in localStorage.
- **FR-011**: The `update_shortcuts` Rust command MUST unregister old shortcuts and register new ones at runtime.
- **FR-012**: Per-platform default shortcuts MUST be provided (macOS uses Cmd, Windows/Linux uses Ctrl).

**Stealth & Content Protection**:

- **FR-013**: All Tauri windows (main overlay and dashboard) MUST have `contentProtected: true`, making them invisible to screen recording and screen sharing applications.
- **FR-014**: The overlay MUST support an invisible cursor mode where the OS cursor is hidden via CSS `cursor: none` and no custom cursor is rendered, making mouse interaction invisible in screen recordings.
- **FR-015**: The `set_app_icon_visibility` Rust command MUST hide/show the application from the taskbar (Windows: `set_skip_taskbar`) and dock (macOS: `set_activation_policy`).
- **FR-016**: A single global shortcut MUST instantly hide all IMAx windows (overlay + dashboard) with no animation delay for emergency stealth.
- **FR-017**: Content protection MUST be toggleable at runtime for scenarios where the user wants to screenshot their own IMAx content.

**Per-User Data & Supabase Sync**:

- **FR-018**: Every SQLite query touching user-owned data MUST include `WHERE user_id = ?` with the authenticated user's Supabase UID.
- **FR-019**: On login, the system MUST pull the user's data from Supabase (conversations, system prompts, settings) and merge it into local SQLite using a last-write-wins strategy with `updated_at` timestamps. API keys and provider configs are excluded from sync and remain device-local.
- **FR-020**: On every write operation, the change MUST be enqueued to the `sync_queue` table for background push to Supabase.
- **FR-021**: The Supabase client used for sync push and pull operations MUST be initialized per-request with the user's access token for Row Level Security enforcement. The service-role key MUST NOT be used for sync data operations — it is reserved for admin tasks (migrations, schema changes) only.
- **FR-022**: RLS policies MUST be defined on every Supabase table using `auth.uid() = user_id` predicates.

**Interview & Sales Modes**:

- **FR-023**: The system MUST support at least four built-in modes (Interview, Sales, Student, General) selectable from both the overlay and the dashboard, plus user-created custom modes.
- **FR-024**: Each mode MUST define a specialized system prompt, a set of quick action buttons, and context-appropriate UI labels. The mode system MUST be extensible via custom mode creation in the dashboard.
- **FR-025**: Interview mode quick actions MUST include: "What should I say?", "STAR my answer", "Follow-up questions", "Recap".
- **FR-026**: Sales mode quick actions MUST include: "Handle objection", "Competitive positioning", "Pricing guidance", "Meeting recap".
- **FR-026b**: Student mode quick actions MUST include: "Explain this concept", "Give me examples", "Quiz me", "Summarize so far".
- **FR-027**: Response settings (length: short/medium/long/auto; language: 30+ options) MUST modify the system prompt prepended to each AI request.

**Screenshot Capture**:

- **FR-028**: The system MUST support multi-monitor screenshot capture via a Rust capture module using the `xcap` crate.
- **FR-029**: Two capture methods MUST be supported: full-screen capture and click-drag selection mode with per-monitor transparent overlay windows.
- **FR-030**: Two processing modes MUST be supported: Auto (submit screenshot with configured prompt immediately) and Manual (attach to input as a file for user to add custom prompt).

**Audio & Transcript**:

- **FR-031**: The system audio capture commands (already registered in Rust) MUST be wired to the overlay's Transcript tab, displaying real-time transcriptions from speech-to-text processing.
- **FR-032**: Device selection for input (microphone) and output (speaker/system audio) MUST be configurable via an Audio settings page.

**Error Handling**:

- **FR-033**: When an AI provider request fails (rate limit, invalid key, network timeout, server error), the overlay MUST display a brief inline error message in the popover area (e.g., "Rate limited. Press Enter to retry") and automatically retry after 3 seconds. The user MAY press Enter to retry immediately. The overlay MUST NOT show modal dialogs or steal keyboard focus.
- **FR-034**: When the FastAPI backend sidecar is unreachable or its process exits, the Tauri app MUST display a non-blocking "Backend offline" indicator on the overlay bar, auto-retry the health endpoint every 5 seconds, and attempt to restart the sidecar process automatically (max 3 restart attempts). Chat features MUST be disabled until the backend recovers.

### Key Entities

- **Conversation**: A multi-message exchange between the user and AI. Attributes: id, user_id, title, mode (interview/sales/student/general/custom), message_count, total_tokens, total_cost_usd, created_at, updated_at.
- **Message**: A single user or assistant message within a conversation. Attributes: id, conversation_id, role (user/assistant/system), content, attached_files, tokens, cost_usd, provider, model, latency_ms, created_at.
- **SystemPrompt**: A reusable system prompt template. Attributes: id, user_id, name, content, mode (interview/sales/student/general/custom), is_default, created_at, updated_at.
- **Mode**: A named configuration combining a system prompt, quick actions, and UI labels. Attributes: id, name, system_prompt_id, quick_actions (ordered JSON array of `{ label: string, prompt: string }` entries), description, is_built_in (true for Interview/Sales/Student/General, false for custom).
- **ShortcutBinding**: A user-customizable keyboard shortcut. Attributes: action_id, key_combination, enabled, platform (per-platform defaults).
- **SyncQueueItem**: A pending write operation queued for Supabase sync. Attributes: id, table_name, operation (insert/update/delete), record_id, payload, user_id, created_at, synced_at.
- **ResponseSettings**: User preferences for AI response behavior. Attributes: response_length (short/medium/auto), language, auto_scroll.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can submit a question and receive a streamed AI response within 2 seconds of pressing Enter, with the overlay expanding and collapsing smoothly (no visual glitches or layout jumps).
- **SC-002**: All IMAx windows are invisible in screen recordings captured by OBS, Zoom, Teams, Meet, and native OS screen recording tools on Windows and macOS.
- **SC-003**: Users can toggle all IMAx windows on/off using a single keyboard shortcut in under 200ms (no perceptible delay).
- **SC-004**: Users can complete a full multi-turn interview coaching session (5+ messages) using only keyboard input and shortcuts, without ever needing to use the mouse.
- **SC-005**: When a user logs in on a new device, all their data from Supabase (conversations, prompts, providers, settings) is available locally within 10 seconds of authentication.
- **SC-006**: No cross-user data leakage: User B never sees User A's conversations, prompts, API keys, or settings under any circumstance.
- **SC-007**: Interview, Sales, Student, and custom mode quick actions produce contextually relevant AI responses that follow the expected coaching/assistance format (STAR structure for interviews, study explanations for students, objection-handling for sales) at least 90% of the time.
- **SC-008**: The overlay bar in collapsed state occupies no more than 54 pixels of vertical screen real estate, making it unobtrusive during full-screen presentations.
- **SC-009**: The app works fully offline with local SQLite data. All core features (chat, modes, conversation history) function without network connectivity.
- **SC-010**: Response settings (length and language) take effect on the very next AI request after being changed, with no app restart required.

## Assumptions

- The user has at least one AI provider configured with a valid API key before using the overlay.
- Supabase project is provisioned with the required tables and RLS policies before sync features are tested.
- The `xcap` Rust crate (for screenshot capture) is compatible with the Tauri v2 build toolchain on both Windows and macOS.
- The `tauri_plugin_global_shortcut` v2 plugin is available and compatible with the current Tauri v2 version used by the project.
- Users are authenticated via Supabase Auth (email/password or Google OAuth) before accessing any feature beyond the login screen.
- The FastAPI backend is running and accessible (default: `http://localhost:8000`) for all AI completion and data persistence operations.
- Response length and language prompt modifications are effective with all supported AI providers (OpenAI, Anthropic, Google, Groq, etc.) — provider-specific prompt engineering may be needed for edge cases.
- On Windows, `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` (Tauri's `content_protected`) is supported on Windows 10 version 2004+ and all Windows 11 versions.

## Scope Boundaries

**In scope**:
- Collapsed-bar overlay with dynamic window resizing
- Overlay session window as separate always-on-top draggable window (P0 bug fix: must appear on "Start IMAx")
- Window-label routing in main.tsx
- Dashboard as separate window
- Global shortcut registration and handling
- Invisible cursor mode
- App icon visibility toggle (actual implementation)
- Per-user data isolation (SQLite WHERE user_id)
- Login-time Supabase data pull and merge
- Background sync_queue push
- Interview, Sales, and Student mode system prompts and quick actions
- Response length and language settings
- Screenshot capture (full-screen and selection mode)
- System audio capture via WASAPI loopback with real-time transcription in overlay Transcript tab
- Keep Engaged toggle
- Custom/extensible mode creation
- Remove dashboard pages: Cost Analytics, Audio, System Prompts (functionality absorbed elsewhere)

**Out of scope** (future features, not this spec):
- macOS NSPanel non-activating panel behavior (Tauri v2 plugin not mature yet on macOS)
- Voice cloning or text-to-speech output
- Video recording or camera integration
- Real-time co-browsing or screen annotation
- AI provider billing integration (beyond cost tracking)
- Mobile or web-only deployment (desktop Tauri only)
- Offline auth (auth requires network; offline grace mode already exists)
- Custom theme colors beyond light/dark/system
