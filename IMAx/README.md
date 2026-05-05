# IMAx Desktop App

IMAx is the main desktop application for maxee. It combines a Tauri shell,
React dashboard and overlay UI, and a FastAPI sidecar backend.

## Launch Model

- Users authenticate with Supabase Auth before using user-owned data features.
- Core assistant workflows use local SQLite first and continue to support
  offline use after authentication.
- Cost logs and traces are always recorded by the backend.
- Cost dashboards, detailed cost logs, traces, and trace analytics require an
  active user-bound `analytics` entitlement.
- The backend enforces locked analytics routes with HTTP 403 and code
  `ANALYTICS_LOCKED`; UI hiding alone is not sufficient.

## Local Development

1. Install frontend dependencies in this directory.
2. Install backend dependencies from `backend/requirements.txt`.
3. Configure environment variables from `.env.example` and
   `backend/.env.example`.
4. Run the FastAPI backend and Vite frontend for browser development, or run
   the Tauri app for desktop validation.

## Verification

- `npm run build`
- `uvicorn backend.main:app`
- Windows Tauri debug build before desktop release
- Locked analytics check: unauthenticated or non-entitled users cannot read
  `/api/logs/*` or `/api/traces/*`

## License

IMAx/maxee is free and open source under the GNU Affero General Public License
v3.0 only (`AGPL-3.0-only`). Derivative and network-hosted modified versions
must keep the source available under the same license. Closed-source or
proprietary paid products require separate written permission from the
copyright holder.
