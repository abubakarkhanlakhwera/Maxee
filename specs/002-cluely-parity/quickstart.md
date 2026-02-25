# Quickstart: Cluely Parity Development Setup

**Feature**: 002-cluely-parity | **Date**: 2026-02-24 (updated 2026-02-26)

## Prerequisites

- Rust toolchain (stable, via rustup)
- Node.js 18+ with npm
- Python 3.10+ with pip
- Supabase project with existing tables (from spec 001)
- Working IMAx development environment (already set up from spec 001)

## Step 1: Verify Rust Dependencies

These dependencies are **already present** in `IMAx/src-tauri/Cargo.toml` (verified 2026-02-26):

```toml
[dependencies]
# Already present:
tauri-plugin-global-shortcut = "2"
xcap = "0.0.14"
wasapi = "0.19"          # WASAPI loopback audio capture
image = "0.25"
tauri = "2"
tauri-plugin-opener = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
base64 = "0.22"
tokio = { version = "1", features = ["full"] }
anyhow = "1"
tracing = "0.1"
```

**No new Cargo.toml changes needed.** All dependencies were added in spec 001 or earlier work.

## Step 2: Update `tauri.conf.json` Main Window

Edit `IMAx/src-tauri/tauri.conf.json` — modify the main window configuration:

```json
{
  "app": {
    "windows": [
      {
        "label": "main",
        "title": "IMAx",
        "width": 600,
        "height": 54,
        "decorations": false,
        "transparent": true,
        "alwaysOnTop": true,
        "skipTaskbar": true,
        "contentProtected": true,
        "resizable": false,
        "center": true
      }
    ]
  }
}
```

**Changes from current**: width 1000→600, height 700→54, decorations true→false, added transparent/alwaysOnTop/skipTaskbar/resizable.

## Step 3: Update Tauri Capabilities

Edit `IMAx/src-tauri/capabilities/default.json` — ensure permissions include:

```json
{
  "permissions": [
    "core:default",
    "opener:default",
    "core:window:default",
    "core:window:allow-create",
    "core:window:allow-close",
    "core:window:allow-hide",
    "core:window:allow-show",
    "core:window:allow-set-size",
    "core:window:allow-set-position",
    "core:window:allow-set-focus",
    "core:window:allow-set-skip-taskbar",
    "core:window:allow-set-content-protected",
    "core:window:allow-current-monitor",
    "core:window:allow-outer-position",
    "global-shortcut:default"
  ],
  "windows": ["main", "overlay", "dashboard", "capture-overlay-*"]
}
```

## Step 4: Fix Overlay Window (P0)

Edit `IMAx/src-tauri/src/lib.rs` — in `create_overlay_window`:

1. Add `.always_on_top(true)` to the `WebviewWindowBuilder` chain
2. Increase the post-creation sleep from 150ms to 300ms for Windows WebView2 init
3. Verify `on_window_event` `CloseRequested` handler hides the window and re-shows dashboard

## Step 5: Remove Dashboard Pages

Remove these routes from `IMAx/src/routes/index.tsx`:
- `/system-prompts` → `SystemPrompts` component
- `/cost-analytics` → `CostAnalytics` component  
- `/audio` → `Audio` component

Remove corresponding sidebar entries from the dashboard layout.
Page component files can be deleted or kept for reference.

## Step 6: Create Rust Modules

Create three new files in `IMAx/src-tauri/src/`:

1. **`window.rs`** — Window management commands (see [contracts/rust-commands.md](contracts/rust-commands.md))
2. **`shortcuts.rs`** — Global shortcut registration (see [contracts/rust-commands.md](contracts/rust-commands.md))
3. **`capture.rs`** — Screen capture with xcap (see [contracts/rust-commands.md](contracts/rust-commands.md))

Register modules in `lib.rs`:
```rust
mod shortcuts;
mod window;
mod capture;
mod speaker;  // Already exists
```

## Step 7: Wire System Audio to Overlay

The WASAPI loopback audio pipeline is fully implemented:
- Rust: `src-tauri/src/speaker/` (mod.rs, windows.rs, commands.rs)
- Frontend hook: `src/hooks/useSystemAudio.ts`

Remaining wiring:
1. Add a Transcript tab/panel to `SessionApp` component in the overlay
2. Call `useSystemAudio()` hook in the overlay, display transcription output
3. Add start/stop toggle button for system audio capture
4. Wire `toggle_system_audio` shortcut to `invoke("start_speaker_capture")` / `invoke("stop_speaker_capture")`

## Step 8: Run SQLite Migration

The migration runs automatically via `database_service.py` schema initialization. Add the modes table to `SCHEMA_SQL` in `backend/services/database_service.py`:

```sql
CREATE TABLE IF NOT EXISTS modes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt_id TEXT,
    quick_actions TEXT NOT NULL DEFAULT '[]',
    is_built_in INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
    FOREIGN KEY (system_prompt_id) REFERENCES system_prompts(id) ON DELETE SET NULL
);
```

## Step 9: Run Supabase Migration

Apply migration via Supabase MCP or dashboard — see [data-model.md](data-model.md) Supabase Migration section for the full SQL.

## Step 10: Install Frontend Dependencies (already present)

All frontend dependencies are already in `package.json`:
- `@tauri-apps/api` ^2
- `@tauri-apps/plugin-global-shortcut` ^2.3.0
- `@tauri-apps/plugin-autostart` ^2.5.0
- `@radix-ui/react-popover` (already installed)

No new npm packages needed.

## Step 11: Verify Build

```bash
# Frontend type check
cd IMAx
npx tsc --noEmit

# Frontend build
npx vite build

# Rust build
cd src-tauri
cargo build

# Backend start
cd ../backend
uvicorn main:app --reload
```

## Development Workflow

1. **Rust changes**: Edit `src-tauri/src/*.rs` → `cargo build` in `src-tauri/`
2. **Frontend changes**: Edit `src/**/*.tsx` → hot-reload via `npm run dev`
3. **Backend changes**: Edit `backend/**/*.py` → auto-reload via uvicorn `--reload`
4. **Full Tauri dev**: `npm run tauri dev` (builds Rust + starts Vite + launches app)

## Reference Code

The Pluely codebase at `pluely/src-tauri/src/` contains reference implementations:
- `pluely/src-tauri/src/shortcuts.rs` — 660 lines, complete shortcut system
- `pluely/src-tauri/src/window.rs` — 210 lines, window management
- `pluely/src-tauri/src/capture.rs` — 310 lines, screen capture

These are read-only references. Adapt patterns but do not copy verbatim — IMAx has different state management (FastAPI backend vs Pluely's in-process DB).
