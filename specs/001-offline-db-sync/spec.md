# Feature Specification: Hybrid Offline-First Storage with Supabase Cloud Sync

**Feature Branch**: `001-offline-db-sync`  
**Created**: 2026-02-23  
**Status**: Draft  
**Input**: User description: "Build IMAx as a free open-source AI assistant based on pluely with FastAPI backend, hybrid storage (offline SQLite + Supabase cloud sync), comprehensive cost/token/metadata logging, fixing pluely flaws, and copying max frontend code from pluely. Visit https://github.com/iamsrikanthnani/pluely for reference. Must have offline DB too plus Supabase."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Offline-First Chat Experience (Priority: P1)

A user opens IMAx without an internet connection (or without Supabase configured). They can chat with AI providers that are available locally (e.g., Ollama), and all conversations, messages, system prompts, and settings are stored in a local SQLite database on their device. When they close and reopen the app, everything is preserved. The app works fully offline for local providers—no cloud dependency whatsoever.

**Why this priority**: This is the foundational requirement. Without offline storage, IMAx cannot function when the backend is unreachable or Supabase is unconfigured. Every other feature depends on reliable local persistence.

**Independent Test**: Start IMAx with no Supabase credentials configured. Send messages to a local Ollama provider. Close the app. Reopen it. Verify all conversations, messages, system prompts, provider configs, and settings are intact. Verify the cost/token logs for each interaction are recorded locally.

**Acceptance Scenarios**:

1. **Given** Supabase is not configured, **When** the user sends a chat message to a local AI provider, **Then** the conversation and message are saved to the local SQLite database with full metadata (tokens, cost, latency, timestamp).
2. **Given** the user has existing local conversations, **When** they restart the app, **Then** all conversations, messages, and metadata are loaded from the local database without data loss.
3. **Given** the backend is running locally, **When** the user performs any CRUD operation (create/edit/delete conversations, system prompts, provider configs), **Then** the operation is persisted to local SQLite immediately.
4. **Given** the app has never connected to Supabase, **When** the user views the Dashboard, **Then** cost analytics, usage summaries, and model breakdowns display data from the local database.

---

### User Story 2 - Supabase Cloud Sync (Priority: P2)

A user configures their Supabase credentials (URL + anon key) in the app settings. From that point, all local data syncs bidirectionally with Supabase. When they use IMAx on a different device with the same Supabase project, their conversations, system prompts, and cost history appear automatically. If they make changes offline, those changes sync when connectivity is restored.

**Why this priority**: Cloud sync enables multi-device access and backup—critical for users who work across machines. However, it builds on top of the offline-first foundation (US1) and should not be required for basic functionality.

**Independent Test**: Configure Supabase on Device A. Create conversations and system prompts. Configure the same Supabase on Device B. Verify all data appears on Device B. Disconnect Device A from the internet, create a new conversation. Reconnect. Verify the conversation syncs to Device B.

**Acceptance Scenarios**:

1. **Given** the user enters valid Supabase credentials, **When** they save the configuration, **Then** the backend validates the connection and begins an initial sync of all local data to Supabase.
2. **Given** Supabase is configured and connected, **When** the user creates a new conversation locally, **Then** it is written to both local SQLite and Supabase within 5 seconds.
3. **Given** the user was offline and created conversations, **When** internet connectivity is restored, **Then** all pending local changes sync to Supabase automatically without user intervention.
4. **Given** two devices share the same Supabase project, **When** Device A creates a conversation, **Then** Device B sees the conversation after its next sync cycle (within 30 seconds of polling or on manual refresh).

---

### User Story 3 - Comprehensive Cost and Usage Tracking (Priority: P3)

A user wants full visibility into their AI spending. Every completion request logs the provider, model, input/output token counts, calculated cost in USD, latency in milliseconds, and timestamps. The dashboard shows daily cost trends, per-model breakdowns, and summary statistics (today, this week, this month, all-time). Individual cost log entries are searchable and filterable.

**Why this priority**: Cost tracking is a core differentiator of IMAx over pluely. Users paying for API keys need granular spending visibility. This depends on the storage layer (US1/US2) being functional first.

**Independent Test**: Send 10 chat messages across 3 different providers/models. Open the Dashboard and verify total cost, token counts, and request counts match. Open Cost Analytics and verify each request appears with correct metadata. Filter by model and verify counts.

**Acceptance Scenarios**:

1. **Given** the user sends a completion request, **When** the response is fully received, **Then** a cost log entry is created with: provider name, model name, input tokens, output tokens, calculated cost (USD), latency (ms), and timestamp.
2. **Given** cost logs exist, **When** the user opens the Dashboard, **Then** summary cards show total cost, total requests, total input tokens, and total output tokens for today/week/month/all-time.
3. **Given** cost logs exist, **When** the user opens Cost Analytics, **Then** all logs are listed grouped by date, searchable by model or provider, showing per-request cost and token details.
4. **Given** cost logs are stored locally, **When** Supabase sync is active, **Then** cost logs are also synced to the cloud for cross-device visibility.

---

### User Story 4 - Pluely Flaw Fixes (Priority: P4)

IMAx corrects the known issues and limitations found in pluely: license gates blocking features, PostHog analytics tracking users, premium API paths creating vendor lock-in, unreliable system audio on certain platforms, window visibility detection issues on Windows, and network errors during API requests. All premium-gated features are free, all telemetry is removed, and API calls go directly to user-selected providers.

**Why this priority**: Fixing these flaws is essential for the value proposition but depends on the core app being functional (US1-US3) first.

**Independent Test**: Verify no license check dialogs or modals appear anywhere in the app. Verify no network requests go to pluely.com or PostHog. Verify all features (response length, language selection, shortcuts, transparency) work without any premium unlock step.

**Acceptance Scenarios**:

1. **Given** a fresh IMAx installation, **When** the user navigates through all pages and features, **Then** no license prompts, activation dialogs, or premium upgrade banners appear.
2. **Given** the app is running, **When** network traffic is monitored, **Then** no requests are sent to analytics services (PostHog, Mixpanel, etc.) or pluely.com servers.
3. **Given** the user configures any AI provider, **When** they send a message, **Then** the API call goes directly from the backend to the provider's endpoint—no proxy or middleware servers.
4. **Given** the user is on Windows, **When** they use the overlay window during a screen share, **Then** the window visibility workarounds from pluely are improved (proper hide/show toggle to avoid detection artifacts).

---

### Edge Cases

- What happens when the local SQLite database file is corrupted or deleted? The app should detect this on startup and create a fresh database with default data (system prompts, settings).
- What happens when Supabase credentials become invalid after initial configuration? The app should continue operating in offline-only mode and show a non-blocking notification that cloud sync is unavailable.
- What happens when the same conversation is edited on two devices simultaneously before sync? The system should use a last-write-wins strategy based on the `updated_at` timestamp.
- What happens when the local database and Supabase have conflicting data during initial sync? The initial sync should merge by taking the most recently updated version of each record.
- What happens when the backend crashes mid-completion? The frontend should detect the SSE connection drop and show an error. Any partial response already streamed should be preserved.
- What happens when a provider's pricing is not in the pricing table? The cost should be recorded as $0.00 with a flag indicating unknown pricing, and the tokens should still be logged.
- What happens when a user deletes a conversation on Device A while offline, but Device B added messages to it? The deletion is a soft-delete (`deleted_at` timestamp). When Device A syncs, the deletion flag propagates to Supabase. Device B picks up the soft-delete on its next sync and hides the conversation. The data remains in the database for potential recovery but is hidden from the UI.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The backend MUST store all data (conversations, messages, system prompts, provider configs, cost logs, user settings) in a local SQLite database as the primary storage.
- **FR-002**: The backend MUST optionally sync all data to a user-configured Supabase instance when credentials are provided.
- **FR-003**: After initial authentication, the backend MUST operate fully offline using the cached auth session and local SQLite database. All features except initial sign-in and cloud sync MUST work without internet connectivity.
- **FR-004**: The sync mechanism MUST handle offline periods by queuing local changes and syncing them when connectivity is restored.
- **FR-005**: Every AI completion request MUST record a cost log entry containing: provider, model, input_tokens, output_tokens, cost_usd, latency_ms, conversation_id, and created_at.
- **FR-006**: Cost calculations MUST use the per-model pricing table in the backend, with graceful handling of unknown models (log tokens, record $0.00 cost).
- **FR-007**: The Dashboard MUST display usage summaries (today/week/month/all-time) with total cost, request count, and token counts sourced from either local DB or Supabase depending on configuration.
- **FR-008**: The Cost Analytics page MUST display individual cost log entries grouped by date, searchable by model or provider name.
- **FR-009**: API keys MUST be encrypted at rest in the local database using Fernet symmetric encryption.
- **FR-010**: The frontend MUST NOT directly access any database—all data operations flow through the FastAPI backend REST API.
- **FR-011**: All Tauri-specific functionality MUST degrade gracefully when running outside Tauri context.
- **FR-012**: No license validation, activation, premium gates, analytics tracking, or telemetry of any kind MUST exist in the application.
- **FR-013**: The application MUST support all pluely-compatible AI providers (OpenAI, Anthropic, Google Gemini, Groq, Mistral, Cohere, Perplexity, OpenRouter, Ollama) plus custom curl-based providers.
- **FR-014**: The sync system MUST expose a settings UI where users can enter Supabase URL and anon key, test the connection, and enable/disable sync.
- **FR-015**: The backend MUST provide a health endpoint that reports local DB status, Supabase connectivity status, and sync queue depth.
- **FR-016**: Conversations MUST support export as markdown files.
- **FR-017**: The backend MUST provide conversation-level aggregates (message_count, total_tokens, total_cost_usd) that auto-update as messages are added.
- **FR-018**: Users MUST authenticate via Supabase Auth (email/password or Google OAuth) before accessing any part of the application. The authenticated user's ID MUST be attached to all local and synced records. Initial sign-in requires Supabase connectivity; subsequent app launches MUST use the locally cached auth session when Supabase is unreachable.
- **FR-019**: All Supabase tables MUST enforce Row-Level Security (RLS) policies so that each user can only read and write their own data.
- **FR-020**: The local SQLite database uses the authenticated user’s ID from Supabase Auth to scope all records. The `user_id` field is always populated from the active auth session.
- **FR-021**: The overlay window MUST preserve the active conversation when hidden or closed. Reopening the overlay MUST restore the same conversation in its prior state, including message history and scroll position.
- **FR-022**: After provider API key verification, the UI MUST display a persistent inline status indicator next to the key field: a green checkmark with response latency (ms) on success, or a red error icon with the error message on failure. No separate page or modal is required.
- **FR-023**: Users MUST authenticate via Supabase Auth before accessing any application functionality. The auth gate applies to all routes (dashboard, overlay, settings). Local data is tied to the authenticated user's identity even when operating offline.
- **FR-024**: The backend MUST write structured logs (JSON format) to a rotating log file in the application data directory. Each log entry MUST include: level (DEBUG/INFO/WARN/ERROR), ISO-8601 timestamp, module name, and message. Log files MUST rotate at 10 MB with 5 file retention.
- **FR-025**: The frontend MUST cache the authenticated user's session (access token, refresh token, user ID, email, expiry) in local storage after successful sign-in. When Supabase is unreachable on app launch, the app MUST use the cached session to identify the user and grant access. Token refresh MUST be attempted silently when connectivity returns. The cached session is invalidated only on explicit logout.

### Key Entities

- **Conversation**: A chat thread containing multiple messages. Key attributes: id (UUID v4), user_id (UUID, owner), title, provider, model, message_count, total_tokens, total_cost_usd, is_pinned, is_archived, created_at, updated_at, deleted_at (nullable, soft-delete), sync_status (`local_only` → `synced` → `pending` → `synced`).
- **Message**: A single message within a conversation. Key attributes: id (UUID v4), user_id (UUID, owner), role (user/assistant/system), content, input_tokens, output_tokens, cost_usd, latency_ms, attachments, timestamp, deleted_at (nullable, soft-delete), sync_status (`local_only` → `synced` → `pending` → `synced`).
- **System Prompt**: A reusable instruction template for AI behavior. Key attributes: id (UUID v4), user_id (UUID, owner), name, prompt text, is_default, created_at, updated_at, sync_status.
- **Provider Config**: Configuration for an AI provider. Key attributes: id (UUID v4), user_id (UUID, owner), provider name, encrypted API key, model name, is_active, custom curl template (for custom providers), sync_status.
- **Cost Log**: An immutable record of a single AI completion's cost. Key attributes: id (UUID v4), user_id (UUID, owner), conversation_id, provider, model, input_tokens, output_tokens, cost_usd, latency_ms, created_at, sync_status.
- **User Settings**: Application preferences. Key attributes: id (UUID v4), user_id (UUID, owner), theme, response_length, response_language, auto_scroll, sync_status.
- **Sync Queue**: Pending local changes awaiting upload to Supabase. Key attributes: id (UUID v4), table_name, record_id, operation (insert/update/delete), payload, created_at, retry_count.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can perform all core operations (chat, manage prompts, configure providers, view analytics) with zero internet connectivity using a local AI provider.
- **SC-002**: After configuring Supabase, all local data syncs to the cloud within 30 seconds of creation or modification.
- **SC-003**: Offline changes sync automatically within 60 seconds of connectivity being restored, with no user intervention required.
- **SC-004**: Every AI completion produces a cost log entry with accurate token counts and cost calculations matching the provider's pricing within 1% margin.
- **SC-005**: The Dashboard loads usage summaries (today/week/month/all-time) within 2 seconds from either local or cloud storage.
- **SC-006**: No network requests to analytics services, license servers, or third-party tracking endpoints exist in the application (verifiable via network inspection).
- **SC-007**: The application starts and is usable within 3 seconds on a standard machine, including local database initialization.
- **SC-008**: Data integrity is maintained across 100 consecutive sync cycles with no data loss, duplication, or corruption.

## Clarifications

### Session 2026-02-23

- Q: How should record IDs be generated to avoid collisions across offline devices? → A: UUIDs (v4) — generated independently on any device, globally unique, no coordination needed.
- Q: What states should `sync_status` track and what triggers transitions? → A: Three states — `local_only` (created locally, never synced), `synced` (matches cloud), `pending` (local changes await upload). Transitions: create → `local_only`; successful sync → `synced`; local edit after sync → `pending`; successful re-sync → `synced`.
- Q: How should deletes propagate across devices during sync? → A: Soft-delete with propagation — mark `deleted_at` timestamp locally, sync the deletion flag to cloud, other devices hide the record on next sync. No hard deletes in the sync flow.
- Q: Is IMAx single-user or multi-user when sharing a Supabase instance? → A: Multi-user with isolation — multiple users can share a Supabase instance but each sees only their own data. Requires Supabase Auth for identity and Row-Level Security (RLS) policies for data isolation.
- Q: Should the floating session window preserve or reset chat state across open/close cycles? → A: Persist — the session window preserves the active conversation when hidden; reopening shows the same conversation.
- Q: How should the UI show provider API key verification results? → A: Inline status — show a persistent green checkmark (with latency) or red error message inline next to each provider’s API key field after verification.
- Q: Should auth gate the entire app or only cloud sync features? → A: Full gate — users MUST sign in (even for offline-only use); local data is tied to their Supabase Auth identity.
- Q: What observability strategy should the backend use for error surfacing and debugging? → A: File logging — write structured logs to a rotating log file in the app data directory; include level, timestamp, module, and message.
- Q: "Session" is used for both auth login state and the floating chat window — how to disambiguate? → A: Rename the floating window to **Overlay** — "Start Overlay" button, `open_overlay` command, `/overlay` route. "Session" is reserved exclusively for auth.
- Q: FR-003 (offline-first, SQLite sufficient) conflicts with FR-018/FR-023 (mandatory Supabase Auth) — how does auth work when Supabase is unreachable? → A: Multi-tenant app with local auth fallback. Initial sign-in requires Supabase connectivity. After first successful auth, the session (access token, refresh token, user ID, email) is cached locally. When Supabase is unreachable, the app uses the cached session to identify the user and allows full offline operation. The cached session is valid until the user explicitly logs out. Token refresh is attempted when connectivity returns.

## Terminology

- **Session**: Exclusively refers to the **auth session** (Supabase Auth login state, tokens, user identity). Never used for the floating chat window.
- **Overlay**: The floating, borderless, always-on-top chat window opened via "Start Overlay" from the dashboard. Formerly referred to as "session window".
- **Dashboard**: The main application window with sidebar navigation, settings, analytics, and conversation history.
- **Multi-tenant**: Multiple users share the same Supabase instance but each user's data is isolated via `user_id` scoping (local SQLite) and Row-Level Security (Supabase). The app identifies users via Supabase Auth.
- **Local auth fallback**: After initial sign-in, the auth session is cached locally. The app uses this cached identity when Supabase is unreachable, enabling full offline operation without re-authentication.

## Assumptions

- Users will bring their own API keys for cloud AI providers; no default keys are shipped.
- Ollama or another local provider is available for fully offline AI interactions; without any provider, chat functionality requires internet.
- Supabase Auth is required for initial sign-in (multi-tenant identity). After first auth, the app operates offline using the cached session. Users cannot bypass auth entirely, but they do not need persistent internet after initial login.
- When Supabase is configured, users authenticate via Supabase Auth; the Supabase project may be shared by multiple users, each seeing only their own data via RLS policies.
- The sync mechanism uses polling (not real-time subscriptions) for simplicity, with a configurable interval defaulting to 30 seconds.
- Conflict resolution uses last-write-wins based on `updated_at` timestamps; no merge conflict UI is needed for v1.
- The local SQLite database file is stored in the application's data directory alongside the backend process.
- Cost pricing tables are maintained manually in the backend codebase; automatic pricing updates from providers are out of scope for v1.
