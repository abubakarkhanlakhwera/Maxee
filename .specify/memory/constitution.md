<!--
Sync Impact Report
===================
Version change: 1.1.0 → 1.2.0 (auth, stealth & window amendments)
Modified principles:
  - IV: Pluely-Compatible UI → added multi-window architecture
    guidance (floating session window, dashboard window)
Added sections:
  - Principle VIII: Supabase Authentication & Auth Gating
  - Principle IX: Stealth & Content Protection
  - Technology Stack row for Supabase Auth
Removed sections: None
Templates requiring updates:
  - plan-template.md ✅ no update needed (generic template)
  - spec-template.md ✅ no update needed (generic template)
  - tasks-template.md ✅ no update needed (generic template)
Follow-up TODOs: None

Previous Report (1.0.0 → 1.1.0):
  - III: Backend-Mediated Storage → Offline-First Local Storage
  - VII: Updated "No ORM" clause for aiosqlite
  - Added aiosqlite to Technology Stack
-->

# IMAx Constitution

## Core Principles

### I. Free & Open Source (NON-NEGOTIABLE)
IMAx MUST remain free and open-source software with no licensing gates,
premium tiers, paywalls, or telemetry/analytics tracking.

- All features MUST be available to every user without restriction.
- No license validation, activation keys, or entitlement checks.
- No analytics SDKs (PostHog, Mixpanel, etc.) collecting user data.
- No premium API endpoints or gated functionality.
- Rationale: IMAx exists as a free alternative. Introducing any form
  of monetization gate or user tracking violates the project's purpose.

### II. Comprehensive Cost & Usage Tracking
Every AI interaction MUST be logged with full metadata so users have
complete visibility into their spending and usage patterns.

- Every completion request MUST record: provider, model, input tokens,
  output tokens, cost (USD), latency (ms), timestamp, and
  conversation context.
- Cost calculations MUST use per-model pricing tables maintained in
  `backend/config/pricing.py`.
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
- No SQLite, no Tauri SQL plugin, no direct database drivers in the
  frontend.
- Cloud sync via Supabase is opt-in and MUST NOT be required for
  core functionality. The app MUST work fully offline.
- When sync is enabled, changes are enqueued to a local sync_queue
  and pushed to Supabase in the background.
- Rationale: Centralizing data access through the backend enables
  server-side validation, consistent cost tracking, and offline-first
  operation. Optional cloud sync adds multi-device capability without
  creating a hard dependency on external services.

### IV. Pluely-Compatible UI & Window Architecture
The frontend MUST reuse pluely's UI components and design system with
adaptations limited to removing restricted features and rebranding.
The app MUST follow pluely's multi-window architecture pattern.

- All Radix UI primitives, Tailwind CSS v4 styling, and component
  structure MUST be preserved from pluely.
- Adaptations MUST only remove: license checks, PostHog analytics,
  pluely API calls, STT/audio capture, and pluely branding.
- New IMAx-specific pages (e.g., Cost Analytics) MUST follow the
  same component patterns and design language.
- The app MUST support multiple Tauri windows: a main session
  window (floating overlay) and a dashboard window (standard).
- Window creation MUST use Tauri's `WebviewWindowBuilder` API
  with appropriate per-window configuration (decorations,
  transparency, always-on-top, content protection).
- Rationale: Maximizing code reuse from pluely accelerates
  development and ensures UI consistency. The multi-window pattern
  separates concerns between quick AI interaction (session) and
  configuration/history (dashboard).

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
All Tauri-specific functionality MUST degrade gracefully when running
outside Tauri context (e.g., in a browser during development).

- Tauri API imports MUST use dynamic `import()` wrapped in
  try/catch blocks.
- Features requiring Tauri (shortcuts, autostart, window management)
  MUST provide fallback behavior or silently skip.
- The core chat/completion workflow MUST function without any Tauri
  APIs available.
- Rationale: Development velocity requires browser-based testing.
  Hard Tauri dependencies break `vite dev` and make debugging
  unnecessarily difficult.

### VII. Simplicity & YAGNI
Features MUST NOT be added speculatively. Every addition MUST solve
a concrete, present user need.

- No abstraction layers beyond what the current architecture requires.
- No microservice decomposition—the FastAPI backend is a single
  service.
- No ORM—aiosqlite provides async SQLite access for local storage,
  and the Supabase client SDK handles cloud sync operations. Raw
  SQL is used intentionally for transparency and control.
- Rationale: IMAx is a desktop tool for individual users. Enterprise
  patterns (service mesh, event sourcing, CQRS) add complexity
  without value at this scale.

### VIII. Supabase Authentication & Auth Gating
Users MUST authenticate via Supabase Auth before accessing the
application. Both email/password and Google OAuth sign-in MUST be
supported.

- The app MUST display a login/signup screen as the initial view.
  No other functionality is accessible until authentication succeeds.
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
- Rationale: Authentication ties data ownership to a user identity,
  enabling secure cloud sync via RLS policies and preventing
  unauthorized access to stored API keys and conversation history.

### IX. Stealth & Content Protection
All application windows MUST be protected from screen capture,
screen recording, and screen sharing.

- Every Tauri window MUST set `contentProtected: true` in its
  configuration or builder call.
- On Windows this invokes `SetWindowDisplayAffinity`; on macOS
  it calls `setContentProtection(true)`.
- Capture overlay windows (if any) are exempt from content
  protection since they are temporary selection surfaces.
- The app MUST NOT expose sensitive content (API keys, conversation
  text) in OS-level previews, thumbnails, or task switcher views.
- Rationale: Users interact with AI using potentially sensitive
  prompts and store API keys in the app. Content protection
  prevents accidental or malicious exposure through screenshots,
  recordings, or screen-sharing.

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
- Backend MUST start without errors via `uvicorn backend.main:app`.

### API Contract
- Frontend-to-backend communication uses REST over HTTP.
- Streaming completions use Server-Sent Events (SSE).
- All API routes are prefixed with `/api/`.
- Response shapes MUST match the Pydantic models in
  `backend/models/`.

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
- **MINOR**: Adding a new principle or materially expanding guidance.
- **PATCH**: Clarifications, typo fixes, non-semantic refinements.

### Compliance Review
- Every pull request MUST be verified against these principles.
- Constitution violations MUST be resolved before merge.
- Complexity beyond what principles allow MUST be justified in the
  PR description with reference to the specific principle being
  waived and why.

**Version**: 1.2.0 | **Ratified**: 2025-07-18 | **Last Amended**: 2026-02-23
