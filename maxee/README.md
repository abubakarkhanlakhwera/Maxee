# maxee Web App

`maxee/` is the public website, download surface, and admin control panel for
the IMAx desktop app.

## Responsibilities

- Publish product, resource, support, legal, status, and download pages.
- Serve the active Windows desktop installer through `/api/download`.
- Provide the admin dashboard for user flow events and analytics access codes.
- Create user-bound `analytics` codes that can be assigned by Supabase user ID
  or email.
- Manage Windows release versions and Google Drive/direct HTTPS MSI links from
  the admin release panel.
- Keep Supabase service-role access server-only.

## Local Development

```bash
npm run dev
npm run lint
npm run build
```

Required environment variables include:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MAXEE_ADMIN_EMAIL`
- `MAXEE_ADMIN_ACCESS_CODE`

## Launch Notes

Analytics access is controlled through Supabase-backed entitlements. Admin code
creation updates `promo_codes`; desktop redemption activates the
`user_feature_entitlements` row for the authenticated user.

Windows releases are controlled by `app_releases` in Supabase. Use the admin
panel to paste a Google Drive or direct HTTPS MSI link, set the version, and
mark one stable Windows x64 release active. Version names MUST use
`vMAJOR.MINOR.PATCH`; MSI files MUST use
`maxee_MAJOR.MINOR.PATCH_x64_en-US.msi`.

## License

IMAx/maxee is free and open source under the GNU Affero General Public License
v3.0 only (`AGPL-3.0-only`). Derivative and network-hosted modified versions
must keep the source available under the same license. Closed-source or
proprietary paid products require separate written permission from the
copyright holder.
