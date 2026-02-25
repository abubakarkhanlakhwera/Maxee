<!--
Sync Impact Report
===================
Version change: 2.0.0 → 2.1.0 (add Windows-first debugging
  principle and platform-specific guidance)

Modified principles:
  - None renamed or redefined

Added sections:
  - Principle XIII: Systematic Debugging & Windows-First Fixing
  - Technology Stack row: Windows 10/11 (primary target platform)

Removed sections: None

Templates requiring updates:
  - plan-template.md   ✅ no update needed (generic template)
  - spec-template.md   ✅ no update needed (generic template)
  - tasks-template.md  ✅ no update needed (generic template)
  - (no commands/ directory exists)

Follow-up TODOs: None

Previous Report (1.2.0 → 2.0.0):
  - IV: Pluely-Compatible UI & Window Architecture → Collapsed-Bar
    Overlay & Multi-Window Architecture (completely redefined)
  - IX: Stealth & Content Protection → expanded
  - Added Principles X, XI, XII
  - Added tauri_plugin_global_shortcut, tauri_plugin_autostart

Previous Report (1.1.0 → 1.2.0):
  - IV: Pluely-Compatible UI → added multi-window architecture
  - Added Principle VIII & IX
  - Added Supabase Auth to Technology Stack

Previous Report (1.0.0 → 1.1.0):
  - III: Backend-Mediated Storage → Offline-First Local Storage
  - VII: Updated "No ORM" clause for aiosqlite
  - Added aiosqlite to Technology Stack
-->

# IMAx Constitution

## Core Principles

### I. Free & Open Source (NON-NEGOTIABLE)
IMAx MUST remain free and open-source software with no licensing
gates, premium tiers, paywalls, or telemetry/analytics tracking.

- All features MUST be available to every user without restriction.
- No license validation, activation keys, or entitlement checks.
- No analytics SDKs (PostHog, Mixpanel, etc.) collecting user data.
- No premium API endpoints or gated functionality.
- Rationale: IMAx exists as a free alternative. Introducing any
  form of monetization gate or user tracking violates the project's
  purpose.

### II. Comprehensive Cost & Usage Tracking
Every AI interaction MUST be logged with full metadata so users have
complete visibility into their spending and usage patterns.

- Every completion request MUST record: provider, model, input
  tokens, output tokens, cost (USD), latency (ms), timestamp, and
  conversation context.
- Cost calculations MUST use per-model pricing tables maintained
  in `backend/config/pricing.py`.
- Supabase triggers MUST automatically update conversation-level
  aggregates (message_count, total_tokens, total_cost_usd).
- The frontend MUST expose dashboards for daily costs, model usage
  breakdown, per-request cost logs, and summary statistics
  (today/week/month/all-time).
- Rationale: Users pay for API keys out of pocket; they deserve
  granular, accurate cost tracking without relying on provider
  dashboards.

### III. Offline-First Local Storage
All persistent data MUST be stored locally in SQLite as the primary
storage layer. The FastAPI backend mediates all data access. Supabase
cloud sync is an optional, user-enabled feature.

- The local SQLite database (`backend/data/imax.db`) is the
  single source of truth for all entities.
- Frontend state persistence uses the REST API (`src/lib/api.ts`)
  for conversations, system prompts, provider configs, cost logs,
  and user settings.
- Ephemeral UI state (theme, shortcuts, response settings) MAY use
  localStorage via `src/lib/storage/`.
- No SQLite, no Tauri SQL plugin, no direct database drivers in
  the frontend.
- Cloud sync via Supabase is opt-in and MUST NOT be required for
  core functionality. The app MUST work fully offline.
- When sync is enabled, changes are enqueued to a local sync_queue
  and pushed to Supabase in the background.
- Rationale: Centralizing data access through the backend enables
  server-side validation, consistent cost tracking, and
  offline-first operation. Optional cloud sync adds multi-device
  capability without creating a hard dependency on external
  services.

### IV. Collapsed-Bar Overlay & Multi-Window Architecture
The main AI interaction surface MUST be a minimal collapsed bar
that expands on demand, matching pluely's proven UX pattern. The
app MUST use window-label-based routing to render different UIs
per Tauri window.

- The overlay window MUST be a ~54px tall, transparent,
  decorationless, always-on-top, skip-taskbar bar anchored at the
  top-center of the screen. It MUST contain only a text input and
  minimal control buttons (hide, dashboard, drag handle, close).
- When the user submits a query, the overlay MUST dynamically
  expand (via `invoke("set_window_height", { height })`) to
  display a popover with the streamed AI response. When the
  popover closes, the window MUST shrink back to ~54px.
- `main.tsx` MUST check `getCurrentWindow().label` at mount time
  and render either the overlay component (for the `"main"`
  window) or the full dashboard tree (for the `"dashboard"`
  window). Capture overlay windows MUST render a minimal overlay
  component with no provider wrappers.
- The dashboard MUST be a separate Tauri window (standard
  decorations, ~1200×800) opened on demand via
  `invoke("open_dashboard")`. Closing the dashboard MUST hide it
  rather than destroy it (preserve React state).
- A "Keep Engaged" / conversation mode toggle (via shortcut or
  button) MUST allow the user to switch between single-response
  mode and multi-turn chat within the overlay.
- All Radix UI primitives, Tailwind CSS v4 styling, and pluely
  component patterns MUST be preserved.
- New IMAx-specific pages (Cost Analytics, Traces, API Keys,
  Profile) MUST follow the same component patterns and design
  language.
- Rationale: The collapsed-bar pattern makes the AI assistant feel
  like an OS-level utility, not a full application. It minimizes
  visual footprint, avoids stealing focus from the user's active
  work, and is critical for stealth during interviews, sales
  calls, and screen-shared meetings.

### V. Multi-Provider Support
IMAx MUST support multiple AI providers through a unified interface
with no provider lock-in.

- Built-in providers: OpenAI, Anthropic, Google Gemini, Groq,
  Mistral, Cohere, Perplexity, OpenRouter, Ollama.
- Users MUST be able to add custom providers via curl-based
  configuration templates.
- API keys MUST be encrypted at rest using Fernet symmetric
  encryption (`backend/services/encryption.py`).
- Provider selection and API key management MUST be entirely
  user-controlled with no default keys shipped.
- Rationale: Users should bring their own API keys and choose
  providers freely. The application MUST NOT favor or lock users
  into any specific provider.

### VI. Graceful Tauri Degradation
All Tauri-specific functionality MUST degrade gracefully when
running outside Tauri context (e.g., in a browser during
development).

- Tauri API imports MUST use dynamic `import()` wrapped in
  try/catch blocks.
- Features requiring Tauri (shortcuts, autostart, window
  management) MUST provide fallback behavior or silently skip.
- The core chat/completion workflow MUST function without any
  Tauri APIs available.
- Rationale: Development velocity requires browser-based testing.
  Hard Tauri dependencies break `vite dev` and make debugging
  unnecessarily difficult.

### VII. Simplicity & YAGNI
Features MUST NOT be added speculatively. Every addition MUST
solve a concrete, present user need.

- No abstraction layers beyond what the current architecture
  requires.
- No microservice decomposition—the FastAPI backend is a single
  service.
- No ORM—aiosqlite provides async SQLite access for local
  storage, and the Supabase client SDK handles cloud sync
  operations. Raw SQL is used intentionally for transparency and
  control.
- Rationale: IMAx is a desktop tool for individual users.
  Enterprise patterns (service mesh, event sourcing, CQRS) add
  complexity without value at this scale.

### VIII. Supabase Authentication & Auth Gating
Users MUST authenticate via Supabase Auth before accessing the
application. Both email/password and Google OAuth sign-in MUST be
supported.

- The app MUST display a login/signup screen as the initial view.
  No other functionality is accessible until authentication
  succeeds.
- Authentication MUST use Supabase Auth with email/password signup
  and Google OAuth as supported sign-in methods.
- The backend MUST proxy auth operations through
  `backend/routers/auth.py` to avoid exposing Supabase service
  role keys to the frontend.
- Authenticated sessions MUST persist across app restarts using
  stored refresh tokens.
- The `user_id` column in all database tables MUST be populated
  from the authenticated user's Supabase UID.
- Logout MUST clear the session and return the user to the login
  screen.
- Rationale: Authentication ties data ownership to a user
  identity, enabling secure cloud sync via RLS policies and
  preventing unauthorized access to stored API keys and
  conversation history.

### IX. Stealth & Content Protection
All application windows MUST be invisible to screen capture,
screen recording, screen sharing, and OS-level previews. The app
MUST provide controls to vanish from visual detection entirely.

- Every Tauri window MUST set `contentProtected: true` in its
  configuration or builder call. On Windows this invokes
  `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)`; on macOS it
  calls `setContentProtection(true)`.
- Capture overlay windows (temporary selection surfaces) are
  exempt from content protection.
- The app MUST NOT expose sensitive content (API keys,
  conversation text) in OS-level previews, thumbnails, or task
  switcher views.
- **Invisible cursor mode**: The overlay MUST support a mode where
  the OS cursor is hidden (`cursor: none` CSS) and replaced by a
  custom-rendered `<MousePointer2>` icon or no cursor at all.
  This prevents screen recordings from revealing mouse interaction
  with the overlay.
- **App icon visibility toggle**: The `set_app_icon_visibility`
  Rust command MUST actually hide/show the app from the
  taskbar (Windows) and dock (macOS). The current no-op stub
  MUST be replaced with platform-specific implementations.
- **Global shortcut instant toggle**: A single hotkey MUST
  instantly show/hide all IMAx windows without any visible
  animation, enabling the user to vanish the app before a
  screen-share participant notices.
- **Runtime content protection control**: Content protection
  MUST be toggleable at runtime (not only at window creation)
  for scenarios where the user needs to screenshot their own
  content.
- Rationale: IMAx is designed for use during interviews, sales
  calls, and other screen-shared contexts. Any visible trace of
  the app (cursor interaction, taskbar icon, screen-capture
  output) could compromise the user's credibility. Stealth MUST
  be comprehensive and instantaneous.

### X. Global Shortcuts & Keyboard-First Interaction
The app MUST register global keyboard shortcuts via
`tauri_plugin_global_shortcut` and expose a fully keyboard-driven
workflow.

- The Rust backend MUST register shortcuts via a centralized
  handler in `shortcuts.rs` (or equivalent) using
  `tauri_plugin_global_shortcut`.
- Required shortcut actions: toggle overlay visibility, toggle
  dashboard, focus input, move overlay window (arrow keys),
  start/stop audio recording, trigger screenshot, toggle system
  audio capture.
- The `update_shortcuts` Rust command MUST NOT be a no-op. It
  MUST unregister old shortcuts and register new ones at runtime.
- Shortcut configuration MUST be stored in localStorage and
  synced to the backend. Users MUST be able to customize all
  key bindings from the Shortcuts settings page.
- Per-platform default shortcuts MUST be provided (macOS uses
  `Cmd`, Windows/Linux uses `Ctrl`).
- Rationale: During interviews and calls, the user cannot
  click UI buttons without risking detection on screen share.
  Every critical action MUST be triggerable by keyboard alone.
  Keyboard shortcuts are not optional polish—they are a core
  stealth requirement.

### XI. Interview & Sales Optimization
IMAx MUST provide purpose-built modes for interview coaching and
sales assistance, with AI behavior tuned for each context.

- The app MUST support named modes (at minimum: Interview, Sales,
  General) selectable from the overlay and dashboard.
- Each mode MUST define: a specialized system prompt, suggested
  quick actions, and context-aware UI hints.
- **Interview mode** MUST: provide behavioral question coaching
  (STAR method prompts), generate follow-up questions, offer
  real-time "what should I say?" assistance, and support live
  transcript analysis when audio capture is active.
- **Sales mode** MUST: provide objection handling suggestions,
  competitive positioning prompts, pricing discussion guidance,
  and meeting recap generation.
- Quick actions in the overlay (e.g., "Assist", "What should I
  say?", "Follow-up questions", "Recap") MUST dispatch
  mode-aware prompts to the AI with conversation context.
- Response settings (length: short/medium/long/auto, language
  selection) MUST be configurable globally and MUST modify the
  system prompt sent to the AI provider. Per-mode overrides
  MAY be added in a future iteration.
- Rationale: IMAx's primary differentiation is helping users
  perform in high-stakes real-time conversations. Generic chat
  is table stakes; mode-specific coaching with contextual quick
  actions is the core value proposition.

### XII. Per-User Data Isolation & Supabase Sync
Every data query—local and remote—MUST be scoped to the
authenticated user. Cross-user data leakage is a critical defect.

- Every SQLite query that touches user-owned data MUST include
  `WHERE user_id = ?` with the authenticated user's UID.
- The backend MUST extract `user_id` from the JWT via
  `Depends(get_current_user)` and pass it to every database
  service method. No endpoint MAY omit user scoping.
- When Supabase sync is enabled, the Supabase client MUST be
  initialized per-request with the user's access token
  (`client.postgrest.auth(access_token)`) so that Row Level
  Security (RLS) policies enforce server-side isolation.
- RLS policies MUST be defined for every Supabase table using
  `auth.uid() = user_id` predicates. Tables without RLS enabled
  MUST NOT store user data.
- On login, the app MUST pull the user's data from Supabase
  (conversations, system prompts, provider configs, settings)
  and merge it into the local SQLite database. Conflicts MUST
  be resolved with a last-write-wins strategy using
  `updated_at` timestamps.
- On every write operation, the change MUST be enqueued to
  `sync_queue` for background push to Supabase when online.
- Rationale: IMAx is a multi-user application with cloud sync.
  Failing to scope data by user exposes API keys, conversation
  history, and personal configuration to other users—an
  unacceptable security and privacy violation.

### XIII. Systematic Debugging & Windows-First Fixing
The primary development and deployment target is Windows 10/11.
All debugging, fixing, and testing workflows MUST prioritize
Windows behavior. Fixes MUST follow a structured diagnostic
process across the full stack (Tauri/Rust ↔ React/TS ↔
FastAPI/Python ↔ Supabase).

- **Windows is the primary platform**. Every build, runtime
  behavior, and path handling assumption MUST be validated on
  Windows first. macOS/Linux support is secondary.
- **Layered diagnosis is mandatory**. Before applying a fix, the
  root cause MUST be isolated to the correct layer:
  1. **Tauri/Rust** — window management, IPC commands, plugin
     initialization, content protection, global shortcuts,
     sidecar process management.
  2. **React/TypeScript** — component rendering, state
     management, Tauri API invocations, routing by window label,
     build/type errors.
  3. **FastAPI/Python** — endpoint errors, database queries,
     SSE streaming, authentication middleware, encryption,
     sidecar startup.
  4. **Supabase** — RLS policy failures, auth token issues,
     sync conflicts, migration errors.
- **Reproduce before fixing**. Every reported bug MUST be
  reproduced locally (or via logs) before code changes are made.
  Speculative fixes without reproduction are prohibited.
- **Build verification after every fix**. After any code change:
  - `npx tsc --noEmit` MUST pass (frontend type safety).
  - `npx tauri build --debug` MUST compile without errors.
  - `uvicorn backend.main:app` MUST start without exceptions.
  - The specific bug scenario MUST be retested.
- **Windows-specific considerations**:
  - File paths MUST use platform-aware APIs (never hardcode
    `/` separators; prefer `std::path::PathBuf` in Rust,
    `pathlib.Path` in Python, `path.join` in Node).
  - Process management (sidecar, backend) MUST handle Windows
    process lifecycle (no POSIX signals; use `taskkill`,
    `TerminateProcess`, or Tauri sidecar kill APIs).
  - Windows Defender, SmartScreen, and firewall interactions
    MUST be considered when debugging network or startup issues.
  - `SetWindowDisplayAffinity` (content protection) and
    `HWND`-level window operations MUST be tested on Windows
    with actual screen-capture tools.
- **Error context MUST be preserved**. Fix commits MUST include
  a concise root-cause description: what layer failed, why, and
  what the fix changes. "Fixed bug" without context is
  insufficient.
- Rationale: IMAx is a Windows-first desktop application. The
  interplay between Tauri's Rust backend, the React frontend,
  the FastAPI sidecar, and Supabase cloud creates a complex
  debugging surface. Without structured diagnosis and
  platform-aware fixing, regressions compound and fixes address
  symptoms rather than root causes.

## Technology Stack

All technology choices are binding. Changes require a constitution
amendment with migration plan.

| Layer | Technology | Version Constraint |
|-------|-----------|-------------------|
| Desktop Shell | Tauri | v2.x |
| Frontend | React + TypeScript | React 19.x, TS 5.x |
| Bundler | Vite | v7.x |
| Styling | Tailwind CSS v4 + Radix UI | Current stable |
| Backend | FastAPI (Python) | 0.115.x+ |
| Local Database | aiosqlite (SQLite) | 0.20.x+ |
| Cloud Database | Supabase (PostgreSQL) | Hosted or self-hosted |
| Authentication | Supabase Auth | Hosted (email + Google OAuth) |
| Encryption | cryptography (Fernet) | Current stable |
| Tokenization | tiktoken | Current stable |
| Global Shortcuts | tauri_plugin_global_shortcut | v2.x |
| Autostart | tauri_plugin_autostart | v2.x |
| Target Platform | Windows 10/11 (primary) | 22H2+ |

## Development Workflow

### Code Organization
- Frontend source lives in `IMAx/src/` with `@/` path alias.
- Backend source lives in `IMAx/backend/` with standard Python
  module structure.
- Barrel exports (`index.ts`) MUST be maintained for every module
  directory.

### Build Verification
- `npx tsc --noEmit` MUST pass with zero errors before any commit.
- `npx vite build` MUST produce a valid dist/ output.
- Backend MUST start without errors via
  `uvicorn backend.main:app`.

### API Contract
- Frontend-to-backend communication uses REST over HTTP.
- Streaming completions use Server-Sent Events (SSE).
- All API routes are prefixed with `/api/`.
- Response shapes MUST match the Pydantic models in
  `backend/models/`.

### Window-Label Routing Contract
- `main.tsx` MUST branch on `getCurrentWindow().label`:
  - `"main"` → render overlay bar component (minimal providers).
  - `"dashboard"` → render full dashboard app tree with
    `AuthProvider`, `SessionProvider`, `AppProvider`, router.
  - Labels starting with `"capture-overlay-"` → render bare
    capture overlay component (no providers, no router).
- This contract MUST be enforced by code review. Rendering the
  wrong component for a window label is a critical defect.

## Governance

This constitution supersedes all other development practices and
conventions for the IMAx project. When in doubt, the principles
above take precedence.

### Amendment Procedure
1. Propose the change with rationale in a pull request modifying
   this file.
2. Document the version bump type (MAJOR/MINOR/PATCH) with
   justification.
3. Update dependent templates if principle changes affect their
   structure.
4. Merge requires explicit approval.

### Versioning Policy
- **MAJOR**: Removing or redefining an existing principle.
- **MINOR**: Adding a new principle or materially expanding
  guidance.
- **PATCH**: Clarifications, typo fixes, non-semantic refinements.

### Compliance Review
- Every pull request MUST be verified against these principles.
- Constitution violations MUST be resolved before merge.
- Complexity beyond what principles allow MUST be justified in
  the PR description with reference to the specific principle
  being waived and why.

**Version**: 2.1.0 | **Ratified**: 2025-07-18 | **Last Amended**: 2026-02-26
