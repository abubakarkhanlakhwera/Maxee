# maxee MSIX build (Microsoft Store)

One-command MSIX packaging for the maxee desktop app, for uploading updates to the
existing Store listing (<https://apps.microsoft.com/detail/9pfnf12xmp04>).

Tauri does **not** produce MSIX (only `.msi` + NSIS `.exe`). This folder packages the
Tauri-built `.exe` into a Store MSIX as a **packaged classic (full-trust) Win32 app**.

## Usage

```powershell
# From IMAx/src-tauri/msix/  (PowerShell)
./build-msix.ps1 -Version 0.1.4.0            # rebuild the app + package (real update)
./build-msix.ps1 -Version 0.1.4.0 -SkipAppBuild   # package the existing exe as-is
./build-msix.ps1 -Version 0.1.4.0 -Sign      # also self-sign for local sideload test
```

Output: `../target/release/bundle/msix/MuhammadAbubakarSiddique.Maxee_<Version>_x64.msix`
→ upload that to Partner Center as a new submission.

## Versioning

- Version is **4-part** and must be **strictly greater** than the last published version.
- Last shipped: **0.1.3.0** → next: **0.1.4.0**.
- The 4th part is usually `0`.

## Prerequisites

| Tool | Needed for | Notes |
|---|---|---|
| Node + npm | frontend build | already used by the app |
| **Rust (rustup) + MSVC C++ Build Tools** | `tauri build` → the `.exe` | required for a *real* update; without it the exe can't be rebuilt with new code |
| Windows 10/11 SDK (`makeappx`, `signtool`) | pack + sign | auto-located under `C:\Program Files (x86)\Windows Kits\10\bin` |

If Rust isn't installed, `-SkipAppBuild` packages whatever `target/release/imax.exe`
already exists — but that ships **stale code** unless the exe was just built. For a
real feature update you must rebuild (drop `-SkipAppBuild`).

## Fixed Store identity — do not change

These live in `AppxManifest.template.xml` and must match Partner Center exactly:

- **Identity Name:** `MuhammadAbubakarSiddique.Maxee`
- **Publisher:** `CN=5E87CE74-7FFF-42A6-A39C-B92A1D2881BF`
- **PublisherDisplayName:** `Muhammad Abubakar Siddique`

Only `Version` is templated (`{{VERSION}}`). The Store **re-signs** the package on
submission, so signing here is only for local sideload test-install.

## What's in this folder (committed, self-contained)

- `build-msix.ps1` — the pipeline.
- `AppxManifest.template.xml` — manifest with `{{VERSION}}` placeholder.
- `Assets/` — Store tiles/logos (all scales + target sizes).
- `priconfig.xml`, `pri.resfiles`, `resources*.pri` — the resource index (asset-only;
  identity-independent, reused as-is). Regenerate with `makepri` only if assets change.

## Test-install a signed package locally

```powershell
Add-AppxPackage -Path .\MuhammadAbubakarSiddique.Maxee_0.1.4.0_x64.msix
```

(Needs the self-signed cert trusted, or a package signed with `-Sign`.)
