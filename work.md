# Work Notes - Supabase study (IMAx + maxee)

## Scope
- Reviewed Supabase usage in both apps (IMAx and maxee) across backend, frontend, and migrations.
- Used Supabase MCP docs search plus Context7 for supabase-js and supabase-py references.

## IMAx - Supabase architecture

### Backend (FastAPI)
- Supabase config and sync bootstrap are wired in [IMAx/backend/main.py](IMAx/backend/main.py) with offline-only fallback when credentials are missing.
- Supabase client helpers (`create_client`, user-scoped client with `postgrest.auth`, and connection testing) live in [IMAx/backend/services/supabase_service.py](IMAx/backend/services/supabase_service.py).
- JWT verification uses JWKS first and falls back to HS256 secret; expired-token grace mode is supported for offline operation in [IMAx/backend/services/auth_middleware.py](IMAx/backend/services/auth_middleware.py).
- Auth endpoints for email/password, Google OAuth (desktop PKCE + browser), refresh, and reset are in [IMAx/backend/routers/auth.py](IMAx/backend/routers/auth.py).
- Sync endpoints (test connection, start/stop, trigger, status) are in [IMAx/backend/routers/sync.py](IMAx/backend/routers/sync.py).
- PostgREST read helper for serverless reads uses anon key plus Authorization header in [IMAx/backend/services/supabase_read_service.py](IMAx/backend/services/supabase_read_service.py).
- Sync engine (push/pull, conflict resolution, delete reconciliation, excluded local-only columns) is in [IMAx/backend/services/sync_service.py](IMAx/backend/services/sync_service.py).
- Supabase env vars and sync interval are defined in [IMAx/backend/config/settings.py](IMAx/backend/config/settings.py).

### Local-first DB + Supabase schema
- SQLite schema includes `user_id` and `sync_status` on all syncable tables, plus user settings fields for Supabase credentials in [IMAx/backend/services/database_service.py](IMAx/backend/services/database_service.py).
- Supabase migrations:
  - Sync columns + indexes: [IMAx/backend/migrations/001_add_sync_columns.sql](IMAx/backend/migrations/001_add_sync_columns.sql)
  - RLS policies per table: [IMAx/backend/migrations/002_enable_rls.sql](IMAx/backend/migrations/002_enable_rls.sql)
  - Traces, spans, feedback + RLS: [IMAx/backend/migrations/003_add_traces_spans_feedback.sql](IMAx/backend/migrations/003_add_traces_spans_feedback.sql)
  - Modes table + RLS: [IMAx/backend/migrations/004_add_modes_table.sql](IMAx/backend/migrations/004_add_modes_table.sql)
  - Traces cost_log_id change: [IMAx/backend/migrations/005_traces_use_cost_log_id.sql](IMAx/backend/migrations/005_traces_use_cost_log_id.sql)
  - user_settings extra_settings: [IMAx/backend/migrations/006_add_extra_settings_to_user_settings.sql](IMAx/backend/migrations/006_add_extra_settings_to_user_settings.sql)

### Frontend (Vite + Tauri)
- Auth state is stored in localStorage and refreshes via backend endpoints in [IMAx/src/contexts/auth.context.tsx](IMAx/src/contexts/auth.context.tsx).
- Frontend Supabase client is used only for auth PKCE (no data access) in [IMAx/src/lib/supabase.ts](IMAx/src/lib/supabase.ts).
- API client adds Authorization headers from cached sessions in [IMAx/src/lib/api.ts](IMAx/src/lib/api.ts).
- Settings sync pushes localStorage preferences to backend (for later Supabase sync) in [IMAx/src/lib/storage/settings-sync.ts](IMAx/src/lib/storage/settings-sync.ts).

### Env configuration
- Frontend Supabase env vars and redirect URL guidance in [IMAx/.env.example](IMAx/.env.example).
- Backend Supabase env vars (URL, anon key, service role) in [IMAx/backend/.env.example](IMAx/backend/.env.example).
- Settings response hides Supabase anon key in [IMAx/backend/routers/settings.py](IMAx/backend/routers/settings.py).

## maxee - Supabase usage (Next.js)
- Server-only admin client uses service role key with session persistence disabled in [maxee/lib/supabase/admin-client.ts](maxee/lib/supabase/admin-client.ts).
- Env accessors for Supabase URL, service role key, and admin access code in [maxee/lib/admin-config.ts](maxee/lib/admin-config.ts).
- Promo workflow and flow-event logging (tables `promo_codes`, `user_flow_events`, RPC `redeem_promo_code`) in [maxee/lib/admin-data.ts](maxee/lib/admin-data.ts).
- Flow tracking API and cookie-based flow session handling in [maxee/app/api/flow/route.ts](maxee/app/api/flow/route.ts) and [maxee/components/FlowTracker.tsx](maxee/components/FlowTracker.tsx).
- Download gate logging and promo redemption in [maxee/app/api/download/route.ts](maxee/app/api/download/route.ts) and [maxee/app/download/actions.ts](maxee/app/download/actions.ts).
- Admin dashboard reads promo codes and recent flow events in [maxee/app/admin/[access]/page.tsx](maxee/app/admin/[access]/page.tsx).

## Requested changes
- Add an admin page to manage promo codes.
- Promo code entry should happen in the desktop Tauri app (IMAx), not on the web download flow.

## Implementation notes
- Web download no longer requires a promo gate; direct download CTA in [maxee/app/download/page.tsx](maxee/app/download/page.tsx).
- Download redirect no longer checks the promo cookie in [maxee/app/api/download/route.ts](maxee/app/api/download/route.ts).
- Desktop promo redemption endpoints added in [IMAx/backend/routers/promo.py](IMAx/backend/routers/promo.py) and registered in [IMAx/backend/main.py](IMAx/backend/main.py).
- Desktop settings now include promo entry UI in [IMAx/src/pages/settings/components/PromoAccess.tsx](IMAx/src/pages/settings/components/PromoAccess.tsx) and [IMAx/src/pages/settings/index.tsx](IMAx/src/pages/settings/index.tsx).

## Cross-app trace correlation
- Promo redemption logs attach `flow_session_id` metadata for correlation with IMAx traces (see [maxee/app/download/actions.ts](maxee/app/download/actions.ts) and [maxee/lib/admin-data.ts](maxee/lib/admin-data.ts)).

## Supabase MCP notes (docs)
- RLS must be enabled for public tables; policies like `auth.uid() = user_id` enforce per-user access. Unauthenticated requests yield `auth.uid()` = null, so policies should guard for auth.
  - https://supabase.com/docs/guides/database/postgres/row-level-security
- Service role keys bypass RLS and must never be used in the browser; keep them server-only.
  - https://supabase.com/docs/guides/database/postgres/roles
- Supabase API security guidance: always enable RLS for public schema or restrict the API schema.
  - https://supabase.com/docs/guides/api/securing-your-api

## Context7 notes
- supabase-js: `createClient` server-side with service role should disable `persistSession` and `autoRefreshToken`.
- supabase-py: `create_client` and `auth.sign_in_with_password` patterns match IMAx backend auth flows; `table().insert/upsert` matches sync engine usage.

## Open questions / follow-ups
- Confirm any additional Supabase usage in IMAx frontend beyond the auth-only client in [IMAx/src/lib/supabase.ts](IMAx/src/lib/supabase.ts).
- Confirm maxee Supabase schema for `promo_codes`, `user_flow_events`, and `redeem_promo_code` matches production constraints.
