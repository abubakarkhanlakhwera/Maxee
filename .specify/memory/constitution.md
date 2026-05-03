<!--
Sync Impact Report
==================
Version change: 2.1.0 -> 3.0.0

Modified principles:
  - I. Free & Open Source (NON-NEGOTIABLE) -> Launch-Ready Product &
    Entitlement Control
  - II. Comprehensive Cost & Usage Tracking -> Comprehensive Cost & Usage
    Tracking With Gated Disclosure
  - VIII. Supabase Authentication & Auth Gating -> Supabase Authentication &
    Feature Entitlements
  - XII. Per-User Data Isolation & Supabase Sync -> Per-User Data And
    Entitlement Isolation

Added sections:
  - Launch readiness checks in Development Workflow
  - User-bound analytics entitlement requirements
  - Supabase MCP/live-schema verification requirement for entitlement changes

Removed sections:
  - Absolute ban on activation keys, entitlement checks, and gated
    functionality

Templates requiring updates:
  - ✅ .specify/templates/plan-template.md   updated
  - ✅ .specify/templates/spec-template.md   updated
  - ✅ .specify/templates/tasks-template.md  updated
  - ⚠ .specify/templates/commands/*.md      pending: directory is not present
  - ✅ IMAx/README.md                        updated
  - ✅ maxee/README.md                       updated
  - ✅ .github/agents/copilot-instructions.md updated

Follow-up items:
  - Live Supabase MCP inspection and migration application remain pending
    because the registered MCP server is not exposed as callable tools in
    this running Codex session.
-->

# IMAx Constitution

## Core Principles

### I. Launch-Ready Product & Entitlement Control
IMAx MUST be developed as a launch-ready product with explicit control over
which authenticated users can access sensitive or commercial features.

- The desktop app in `IMAx/` is the primary product.
- The web app in `maxee/` is the public website, download surface, and admin
  control panel.
- Core assistant usage MUST remain available after Supabase authentication and
  user API-key setup.
- Analytics features MAY be gated by user-bound feature entitlements.
- Analytics gates MUST be enforced by the backend, not only hidden in the UI.
- Entitlement codes MUST be scoped to a Supabase user ID or assigned email
  whenever the admin intends access for a specific user.
- Service-role secrets MUST remain server-only and MUST NOT be exposed in
  browser bundles, desktop frontend code, or packaged client assets.
- Rationale: The project is moving from a purely open distribution model to a
  controlled launch model. Access control is now a product requirement, and it
  must be implemented without weakening user-data security.

### II. Comprehensive Cost & Usage Tracking With Gated Disclosure
Every AI interaction MUST be logged with enough metadata to support accurate
cost accounting, debugging, and analytics. Disclosure of that analytics data
MUST require an active `analytics` entitlement.

- Every completion request MUST record provider, model, input tokens, output
  tokens, cost in USD, latency in milliseconds, timestamp, success state, and
  conversation or session context.
- Cost calculations MUST use per-model pricing tables maintained in
  `backend/config/pricing.py`.
- Cost logs and traces MUST continue to be recorded even when analytics access
  is locked.
- The `/api/logs/*` and `/api/traces/*` endpoints MUST reject users without an
  active analytics entitlement using HTTP 403 and a stable error code.
- Dashboard cost widgets, detailed cost logs, trace lists, trace detail,
  trace summaries, and trace feedback surfaces MUST remain locked until the
  entitlement is active.
- Rationale: Launch analytics are valuable operational data. The system must
  keep collecting them for accuracy while only disclosing them to entitled
  users.

### III. Offline-First Local Storage
All persistent desktop data MUST use SQLite as the primary local storage layer.
The FastAPI backend mediates all data access. Supabase cloud sync is optional
except for authentication and launch entitlements.

- The local SQLite database is the source of truth for offline operation.
- Frontend persistence MUST use the REST API in `src/lib/api.ts` for user data.
- Ephemeral UI state MAY use localStorage through `src/lib/storage/`.
- Frontend code MUST NOT use direct SQLite drivers or direct database access.
- Cloud sync via Supabase MUST be opt-in for user data and MUST NOT be required
  for the core assistant workflow after authentication.
- Entitlement status MAY be cached locally after successful redemption, but
  Supabase remains authoritative when configured and reachable.
- Rationale: Offline-first storage keeps the desktop app responsive and usable
  while Supabase provides identity, sync, and controlled launch access.

### IV. Collapsed-Bar Overlay & Multi-Window Architecture
The main AI interaction surface MUST be a minimal collapsed bar that expands
on demand. The app MUST route UI by Tauri window label.

- The overlay window MUST be transparent, decorationless, always on top, and
  skip the taskbar when configured for stealth.
- The overlay MUST expand only when the user submits or requests assistance,
  then collapse when the response view closes.
- `main.tsx` MUST branch by `getCurrentWindow().label` and render the correct
  component tree for main, dashboard, and capture overlay windows.
- The dashboard MUST run in a separate Tauri window opened on demand.
- New pages MUST follow the same component patterns, Radix UI primitives, and
  Tailwind CSS v4 design language.
- Rationale: The collapsed overlay keeps the assistant available without
  turning it into a distracting full-screen application.

### V. Multi-Provider Support
IMAx MUST support multiple AI providers through a unified interface with no
provider lock-in.

- Built-in providers include OpenAI, Anthropic, Google Gemini, Groq, Mistral,
  Cohere, Perplexity, OpenRouter, and Ollama.
- Users MUST be able to add custom providers through curl-based templates.
- API keys MUST be encrypted at rest with Fernet symmetric encryption in
  `backend/services/encryption.py`.
- Provider selection and API-key management MUST be user-controlled.
- Rationale: Users bring their own providers and keys. The app must not force
  one vendor or one hosted key strategy.

### VI. Graceful Tauri Degradation
Tauri-specific functionality MUST degrade gracefully in browser development
mode.

- Tauri API imports MUST use dynamic `import()` wrapped in error handling.
- Shortcuts, autostart, window management, and content protection MUST skip or
  provide browser-safe fallback behavior outside Tauri.
- Core chat and completion workflows MUST run without Tauri APIs available.
- Rationale: Browser-based development is required for velocity, and hard
  Tauri dependencies block routine debugging.

### VII. Simplicity & YAGNI
Features MUST solve a current product need and avoid speculative complexity.

- The FastAPI backend MUST remain a single service.
- Raw SQL and the Supabase SDK are preferred over new ORM layers.
- New abstractions MUST remove real duplication or enforce a concrete
  security or product invariant.
- Launch entitlements MUST reuse Supabase Auth and existing promo/admin flows
  instead of adding a separate licensing system.
- Rationale: IMAx is a desktop product with a web launch surface. Extra
  architecture must earn its maintenance cost.

### VIII. Supabase Authentication & Feature Entitlements
Users MUST authenticate with Supabase Auth before accessing the app. Analytics
features MUST also require an active Supabase-backed entitlement.

- Email/password and Google OAuth sign-in MUST be supported.
- The backend MUST proxy auth operations and MUST NOT expose service-role keys
  to frontend clients.
- Authenticated sessions MUST persist across app restarts through refresh
  tokens.
- The authenticated Supabase UID MUST populate `user_id` for user-owned data.
- A user has analytics access only when an active `analytics` entitlement
  exists for that Supabase UID and is within its validity window.
- Promo/code redemption MUST validate assignment by user ID or email when the
  code is user-bound.
- Rationale: Authentication proves identity; entitlements determine which
  launch features that identity may use.

### IX. Stealth & Content Protection
Application windows MUST protect sensitive content from screen capture, OS
previews, and accidental visual disclosure.

- Every non-capture Tauri window MUST enable content protection.
- Sensitive content such as API keys, conversation text, traces, and costs MUST
  NOT appear in OS task switchers, previews, or capture output when protection
  is enabled.
- A global shortcut MUST instantly show or hide IMAx windows.
- Runtime content protection controls MUST exist for user-approved screenshots.
- Rationale: IMAx is designed for high-stakes calls and screen-shared contexts.
  Stealth failures are product failures.

### X. Global Shortcuts & Keyboard-First Interaction
The app MUST expose critical workflows through global keyboard shortcuts.

- Shortcut registration MUST use `tauri_plugin_global_shortcut`.
- Required actions include overlay visibility, dashboard visibility, input
  focus, overlay movement, audio recording, screenshot, and system audio
  capture.
- Shortcut updates MUST unregister old bindings and register new bindings at
  runtime.
- Users MUST be able to customize all key bindings.
- Rationale: Keyboard-first interaction is required when mouse interaction
  would reveal or disrupt the assistant.

### XI. Interview & Sales Optimization
IMAx MUST provide purpose-built modes for interview coaching and sales
assistance.

- Built-in modes MUST include Interview, Sales, and General.
- Each mode MUST define a system prompt, quick actions, and context-aware UI
  hints.
- Interview mode MUST support STAR-method coaching, follow-up questions, and
  real-time answer assistance.
- Sales mode MUST support objection handling, positioning, pricing guidance,
  and meeting recap generation.
- Rationale: Mode-specific real-time assistance is the product's core value,
  not optional polish.

### XII. Per-User Data And Entitlement Isolation
Every local and remote data query MUST be scoped to the authenticated user.
Cross-user data or entitlement leakage is a critical defect.

- Every SQLite query for user-owned data MUST include `user_id` scoping.
- Backend routes MUST derive `user_id` from the verified JWT.
- Supabase sync MUST use per-user access tokens for RLS-protected data
  operations unless a server-only administrative action explicitly requires
  service-role access.
- RLS policies MUST exist for every Supabase table in an exposed schema that
  stores user data, entitlements, promo redemptions, or flow events.
- Analytics entitlements MUST be keyed by `user_id` and `feature_key`.
- Direct authenticated-user writes to entitlement tables MUST be prohibited.
- Rationale: API keys, conversations, traces, cost logs, and launch access are
  user-specific assets.

### XIII. Systematic Debugging & Windows-First Fixing
Windows 10/11 is the primary target. Fixes MUST follow a layered diagnostic
process across Tauri/Rust, React/TypeScript, FastAPI/Python, and Supabase.

- Windows behavior MUST be validated before declaring launch readiness.
- Bugs MUST be reproduced locally or through logs before code changes.
- Fixes MUST identify the failed layer and include root-cause context.
- After code changes, TypeScript, Tauri, backend startup, and the affected
  scenario MUST be verified when tool availability permits.
- Rationale: The product spans desktop shell, web UI, backend sidecar, and
  Supabase. Unstructured fixes create regressions.

## Technology Stack

All technology choices are binding. Changes require a constitution amendment
with a migration plan.

| Layer | Technology | Version Constraint |
|-------|------------|-------------------|
| Desktop Shell | Tauri | v2.x |
| Desktop Frontend | React + TypeScript | React 19.x, TS 5.x |
| Desktop Bundler | Vite | v7.x |
| Public Website | Next.js + React | Next 16.x, React 19.x |
| Styling | Tailwind CSS v4 + Radix UI | Current stable |
| Backend | FastAPI (Python) | 0.115.x+ |
| Local Database | aiosqlite (SQLite) | 0.20.x+ |
| Cloud Database | Supabase (PostgreSQL) | Hosted project |
| Authentication | Supabase Auth | Email/password + Google OAuth |
| Entitlements | Supabase PostgreSQL + RLS; service role only in maxee server routes | User-bound analytics |
| Encryption | cryptography (Fernet) | Current stable |
| Tokenization | tiktoken | Current stable |
| Global Shortcuts | tauri_plugin_global_shortcut | v2.x |
| Autostart | tauri_plugin_autostart | v2.x |
| Target Platform | Windows 10/11 primary | 22H2+ |

## Development Workflow

### Code Organization
- Desktop frontend source lives in `IMAx/src/` with the `@/` path alias.
- Desktop backend source lives in `IMAx/backend/`.
- Tauri shell source lives in `IMAx/src-tauri/`.
- Public website, download, and admin source lives in `maxee/`.
- Barrel exports MUST be maintained for module directories that already use
  them.

### Launch Readiness
- The app MUST start from a clean install with documented environment
  variables.
- The web app MUST provide a working download path and admin promo/code
  management.
- Protected analytics UI MUST show a locked state without making protected API
  calls.
- Direct calls to protected analytics endpoints MUST return HTTP 403 without
  an entitlement.
- A valid assigned code MUST activate analytics only for the intended user.
- Invalid, expired, disabled, exhausted, or wrong-user codes MUST NOT create an
  entitlement.

### Build Verification
- `npx tsc --noEmit` or the project build script MUST pass before release.
- `npx vite build` MUST produce a valid desktop frontend bundle.
- `npm run build` in `maxee/` MUST pass before publishing the web app.
- The backend MUST start without errors through `uvicorn backend.main:app`.
- Windows Tauri debug builds MUST compile before desktop release.

### API Contract
- Frontend-to-backend communication uses REST over HTTP.
- Streaming completions use Server-Sent Events.
- All backend API routes are prefixed with `/api/`.
- Response shapes MUST match backend models or documented typed API helpers.
- Locked analytics responses MUST use HTTP 403 with code
  `ANALYTICS_LOCKED`.

### Supabase Change Control
- Supabase schema changes MUST be inspected against the live project before
  application.
- RLS MUST be enabled on public tables that store user, entitlement, promo, or
  flow data.
- Service-role operations MUST remain server-only.
- Security-definer functions MUST NOT be introduced in exposed schemas unless
  there is no safer design and the function sets an explicit `search_path`.
- MCP, SQL editor, or CLI verification MUST confirm policies and redemption
  behavior after entitlement migrations.

## Governance

This constitution supersedes other development practices and conventions for
the IMAx project. When in doubt, the principles above take precedence.

### Amendment Procedure
1. Propose the change with rationale in a pull request modifying this file.
2. Document the version bump type with justification.
3. Update dependent templates and runtime guidance when principles change.
4. Include migration and rollout steps for Supabase or entitlement changes.
5. Merge requires explicit approval.

### Versioning Policy
- MAJOR: Removing or redefining a principle, including changing access or
  entitlement policy.
- MINOR: Adding a principle or materially expanding governance.
- PATCH: Clarifications, typo fixes, or non-semantic refinements.

### Compliance Review
- Every pull request MUST be checked against these principles.
- Constitution violations MUST be resolved before merge.
- Entitlement, auth, RLS, and service-role changes MUST receive explicit
  security review.
- Complexity beyond what principles allow MUST be justified in the pull
  request with reference to the affected principle.

**Version**: 3.0.0 | **Ratified**: 2025-07-18 | **Last Amended**: 2026-05-03
