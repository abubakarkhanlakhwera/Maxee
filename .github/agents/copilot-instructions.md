# IMAx-001 Development Guidelines

Auto-generated guidance has been normalized for the current launch model.
Follow `.specify/memory/constitution.md` first when instructions conflict.

## Active Technologies

- Desktop: Tauri v2, React 19, TypeScript 5, Vite 7, Tailwind CSS v4,
  Radix UI.
- Backend: FastAPI, Python 3.11+, aiosqlite, Supabase Python SDK,
  PyJWT, cryptography, tiktoken.
- Web/Admin: Next.js 16, React 19, Supabase JS.
- Data: SQLite local-first storage, Supabase PostgreSQL for Auth, sync,
  promo codes, flow events, and user feature entitlements.

## Launch Rules

- `IMAx/` is the desktop app.
- `maxee/` is the public website, download flow, and admin control panel.
- Cost logs and traces are recorded for every AI interaction.
- Analytics disclosure is gated by a user-bound `analytics` entitlement.
- Desktop backend routes under `/api/logs/*` and `/api/traces/*` must reject
  non-entitled users with HTTP 403 and code `ANALYTICS_LOCKED`.
- Supabase service-role keys are server-only. Never add them to browser code,
  Tauri frontend code, or `NEXT_PUBLIC_*` variables.
- Public Supabase tables storing user, entitlement, promo, redemption, or flow
  data require reviewed RLS policies.

## Verification Commands

- Desktop frontend: `cd IMAx && npm run build`
- Desktop backend: `cd IMAx && uvicorn backend.main:app`
- Web/admin: `cd maxee && npm run lint && npm run build`

## Recent Changes

- Constitution v3.0.0 replaces the old no-gating rule with launch-ready,
  user-bound analytics entitlements.

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
