# Research: Cluely Parity — Full Functional Overhaul

**Feature**: 002-cluely-parity | **Date**: 2026-02-24 (updated 2026-02-26)

## 1. Tauri v2 Window Management & Multi-Window Architecture

**Decision**: Use `WebviewWindowBuilder` in Rust to create dashboard and capture-overlay windows on demand. Use `window.set_size(LogicalSize::new(600.0, height))` for dynamic overlay resizing.

**Rationale**: Tauri v2's `WebviewWindowBuilder` supports all required window properties: `decorations(false)`, `transparent(true)`, `always_on_top(true)`, `skip_taskbar(true)`, `content_protected(true)`. Pluely's `window.rs` (210 lines) demonstrates a proven pattern for `set_window_height`, `open_dashboard`, and `toggle_dashboard` commands that we can adapt directly.

**Alternatives considered**:
- **Single window with internal routing**: Rejected — prevents multi-monitor usage, forces dashboard navigation to leave the overlay view, violates constitution IV.
- **Pre-created hidden windows**: Rejected for capture overlays (dynamic count per monitor), accepted for dashboard (hide-on-close pattern preserves React state).

**Key findings from Context7 (Tauri v2 docs)**:
```rust
// Window creation pattern
let window = tauri::WebviewWindowBuilder::new(
    app, "dashboard", tauri::WebviewUrl::App("index.html".into())
)
.title("IMAx Dashboard")
.inner_size(1200.0, 800.0)
.content_protected(true)
.build()?;

// Dynamic resize
let window = app.get_webview_window("main").unwrap();
window.set_size(tauri::LogicalSize::new(600.0, height as f64))?;
```

**Key findings from Pluely reference (`window.rs`)**:
- `set_window_height`: Takes `height: u32`, gets `"main"` window, calls `set_size(LogicalSize::new(600.0, height as f64))`
- `open_dashboard`: Creates window if not exists via `create_dashboard_window()`, else calls `window.show()` + `window.set_focus()`
- `create_dashboard_window`: 1200×800, content_protected, uses `on_window_event` to intercept `CloseRequested` → `window.hide()` instead of destroy
- `position_window_top_center`: Gets primary monitor via `window.current_monitor()`, calculates x from `(monitor_width - 600) / 2`, sets position

## 2. Global Shortcuts via `tauri-plugin-global-shortcut`

**Decision**: Use `tauri-plugin-global-shortcut` v2 with a centralized Rust handler in `shortcuts.rs`. Store shortcut config in frontend localStorage, pass to Rust via `update_shortcuts` command.

**Rationale**: The plugin provides cross-platform shortcut registration with runtime re-registration capability. Pluely's `shortcuts.rs` (660 lines) provides a complete, battle-tested implementation with `RegisteredShortcuts` managed state, `ShortcutsConfig` struct, and `handle_shortcut_action` dispatch.

**Alternatives considered**:
- **Frontend-only shortcuts (JS)**: Rejected — JS shortcuts only work when the window is focused. Global shortcuts must work when any other app has focus.
- **OS-native hotkey libraries**: Rejected — `tauri-plugin-global-shortcut` is the official Tauri solution and handles cross-platform differences.

**Key findings from Context7 (Tauri v2 docs)**:
```rust
// Registration in Rust
app.handle().plugin(
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(move |app, shortcut, event| {
            if event.state == ShortcutState::Pressed {
                handle_shortcut(app, shortcut);
            }
        })
        .build(),
)?;
```

**Key findings from Pluely reference (`shortcuts.rs`)**:
- `RegisteredShortcuts`: Mutex-wrapped HashMap of `shortcut_string → action_name`
- `update_shortcuts`: Calls `global_shortcut.unregister_all()`, then re-registers each binding from `ShortcutsConfig`
- `handle_shortcut_action`: Match on action name → dispatch (toggle_window, toggle_dashboard, focus_input, move_window_up/down/left/right, audio_recording, screenshot, system_audio)
- `MoveWindowState`: Tracks continuous window movement with debounced position updates
- Platform detection: `#[cfg(target_os = "macos")]` vs `#[cfg(target_os = "windows")]` for default key combos

**Cargo.toml addition required**:
```toml
[dependencies]
tauri-plugin-global-shortcut = "2"
```

**Note**: `@tauri-apps/plugin-global-shortcut` is already in `package.json` but `tauri-plugin-global-shortcut` is **missing from Cargo.toml** — this is a critical gap that must be fixed.

## 3. Screen Capture with `xcap` Crate

**Decision**: Use the `xcap` crate for multi-monitor screenshot capture with per-monitor overlay windows for selection mode.

**Rationale**: `xcap` provides cross-platform screen capture (Windows/macOS/Linux) with `Monitor::all()` for multi-monitor support and `monitor.capture_image()` for full-monitor capture. Pluely's `capture.rs` (310 lines) demonstrates the exact pattern needed.

**Alternatives considered**:
- **Tauri screenshot plugin**: Does not exist as an official plugin for v2.
- **Platform-specific APIs directly**: Rejected — `xcap` already abstracts Windows (`BitBlt`/`WGC`) and macOS (`CGDisplay`) capture APIs.
- **WebRTC `getDisplayMedia`**: Rejected — requires user permission dialog each time, breaks stealth requirement.

**Key findings from Context7 (`xcap` docs)**:
```rust
use xcap::Monitor;

// List all monitors
let monitors = Monitor::all()?;

// Capture specific monitor
let image = monitor.capture_image()?;

// Save or encode
image.save("screenshot.png")?;
```

**Key findings from Pluely reference (`capture.rs`)**:
- `CaptureState`: Managed state with `captured_monitors: HashMap<String, DynamicImage>` — stores per-monitor captures for region cropping
- `start_screen_capture`: Calls `Monitor::all()`, creates transparent overlay window per monitor at monitor's position/size, captures each monitor's image into `CaptureState`
- `capture_selected_area(x, y, width, height, monitor_label)`: Retrieves stored image from HashMap, crops to rect, encodes PNG → base64
- `capture_to_base64(monitor_label)`: Full-monitor capture → base64 (no cropping)
- `close_overlay_window(label)`: Destroys the capture overlay window after selection

**Cargo.toml additions required**:
```toml
[dependencies]
xcap = "0.0.14"
image = "0.25"
```

## 4. Supabase RLS & Per-User Data Isolation

**Decision**: Existing RLS policies are sufficient for all current tables. Only the new `modes` table needs a migration to add RLS policies.

**Rationale**: Verified via Supabase MCP that all 10 existing tables have RLS enabled with 37 total policies using `auth.uid() = user_id` predicates for SELECT, INSERT, UPDATE, and DELETE operations.

**Alternatives considered**:
- **Application-level filtering only**: Rejected — RLS provides defense-in-depth at the database level, preventing data leakage even if application code has bugs.
- **Supabase service role key**: Rejected — using user access tokens with RLS is more secure and enforces isolation server-side.

**Verified Supabase state** (via `mcp_supabase_execute_sql`):

| Table | RLS | Policies |
|-------|-----|----------|
| conversations | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| messages | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| system_prompts | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| provider_configs | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| user_settings | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| cost_logs | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| traces | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |
| spans | ✅ | SELECT, INSERT, UPDATE (user_id = auth.uid()) |
| feedback | ✅ | SELECT, INSERT, UPDATE (user_id = auth.uid()) |
| api_key_pool | ✅ | SELECT, INSERT, UPDATE, DELETE (user_id = auth.uid()) |

**Migration needed**: `004_add_modes_table.sql` — create `modes` table in Supabase with same RLS pattern.

## 5. App Icon Visibility (Taskbar/Dock Hiding)

**Decision**: Replace the no-op `set_app_icon_visibility` stub in `lib.rs` with platform-specific implementations from Pluely.

**Rationale**: Pluely's implementation provides working code for both platforms.

**Key findings from Pluely reference (`shortcuts.rs`)**:
```rust
#[tauri::command]
pub fn set_app_icon_visibility(app: tauri::AppHandle, visible: bool) {
    #[cfg(target_os = "macos")]
    {
        use tauri::ActivationPolicy;
        if visible {
            app.set_activation_policy(ActivationPolicy::Regular);
        } else {
            app.set_activation_policy(ActivationPolicy::Accessory);
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.set_skip_taskbar(!visible);
        }
    }
}
```

## 6. Window-Label Routing in `main.tsx`

**Decision**: Refactor `main.tsx` to read `getCurrentWindow().label` and render different component trees per label. Use try/catch for Tauri API import to support browser development.

**Rationale**: Constitution IV mandates this pattern. Current `main.tsx` renders a single `BrowserRouter` → full app tree regardless of window context.

**Implementation pattern**:
```tsx
// main.tsx
import { getCurrentWindow } from '@tauri-apps/api/window';

let windowLabel = 'main'; // default for browser
try {
  windowLabel = getCurrentWindow().label;
} catch {
  // Running in browser — use default
}

const root = document.getElementById('root')!;

switch (windowLabel) {
  case 'main':
    createRoot(root).render(<OverlayApp />);
    break;
  case 'dashboard':
    createRoot(root).render(<DashboardApp />);
    break;
  default:
    if (windowLabel.startsWith('capture-overlay-')) {
      createRoot(root).render(<CaptureOverlay />);
    }
    break;
}
```

## 7. Modes Architecture

**Decision**: Store modes in a flat SQLite table with JSON-serialized quick_actions. Built-in modes are seeded on first launch. Custom modes are user-created.

**Rationale**: Flat table with JSON column is the simplest approach (constitution VII). No need for a separate `quick_actions` junction table — the ordered list is always read/written as a unit.

**Alternatives considered**:
- **Separate `quick_actions` table with FK to modes**: Rejected — over-normalized for 4-6 actions per mode. JSON array in a single column is simpler and sufficient.
- **Hardcoded modes in frontend**: Rejected — prevents custom mode creation and Supabase sync.
- **Mode config files**: Rejected — doesn't integrate with existing SQLite/Supabase sync pipeline.

**Built-in mode seeds**:
| Mode | System Prompt Theme | Quick Actions |
|------|-------------------|---------------|
| Interview | STAR method coaching, behavioral questions, response structuring | What should I say?, STAR my answer, Follow-up questions, Recap |
| Sales | Objection handling, competitive positioning, deal support | Handle objection, Competitive positioning, Pricing guidance, Meeting recap |
| Student | Study companion, concept explanation, active recall | Explain this concept, Give me examples, Quiz me, Summarize so far |
| General | General-purpose AI assistant | Assist, What should I say?, Follow-up questions, Recap |

## 8. Existing Codebase Gaps Identified

| Gap | Current State | Required State | Impact |
|-----|--------------|----------------|--------|
| `set_window_height` | Missing from Rust (called by `useWindow.ts` but not implemented) | Implemented in `window.rs` | **Critical** — runtime error |
| `set_app_icon_visibility` | No-op stub in `lib.rs` | Platform-specific implementation | **High** — stealth broken |
| `update_shortcuts` | No-op stub in `lib.rs` | Full implementation in `shortcuts.rs` | **High** — shortcuts non-functional |
| `open_dashboard` | Not implemented | Implemented in `window.rs` | **High** — dashboard as separate window |
| `tauri-plugin-global-shortcut` in Cargo.toml | Missing (only in package.json) | Added to Cargo.toml dependencies | **Critical** — shortcuts won't compile |
| Main window dimensions | 1000×700 in tauri.conf.json | 600×54 | **Critical** — wrong UX paradigm |
| Window decorations | `decorations: true` | `decorations: false` | **High** — visible title bar |
| `main.tsx` routing | Single BrowserRouter, no label check | Window-label branching | **Critical** — wrong component per window |
| Modes table | Does not exist | SQLite + Supabase with RLS | **Medium** — modes feature blocked |
| Overlay `always_on_top` | Missing from `create_overlay_window` | `.always_on_top(true)` added to builder | **High** — overlay gets buried behind other apps |
| Overlay `move_window` | Only targets `"main"` label | Must also target `"overlay"` window | **Medium** — overlay can't be repositioned via keyboard |
| Dashboard page removal | Cost Analytics, Audio, System Prompts pages exist | Remove routes, sidebar entries, and page components | **Low** — cleanup, functionality absorbed elsewhere |
| WASAPI audio wiring | Capture pipeline exists in `speaker/` module, not connected to overlay Transcript tab | Wire `useSystemAudio` hook → Transcript tab display | **Medium** — audio capture exists but UI integration incomplete |
| P0 overlay bug | "Start IMAx" doesn't open overlay on Windows | Fix `show_overlay_window` + add 150ms→300ms delay, ensure `always_on_top` | **Critical** — core feature broken |

## 9. Overlay Session Window Lifecycle (P0 Bug Analysis)

**Decision**: Fix the overlay session window by adding `always_on_top(true)` to `create_overlay_window`, increasing the WebView2 init delay from 150ms to 300ms on Windows, and ensuring the close handler correctly hides (not destroys) the window.

**Rationale**: Detailed codebase analysis revealed 6 findings about why the overlay fails on Windows. The root causes are: (1) missing `always_on_top(true)` causes the overlay to appear behind other windows, (2) the 150ms WebView2 initialization delay is fragile and may be insufficient on slower machines, (3) the window appears but users don't see it because it's not on top.

**Research findings (from codebase analysis)**:

| # | Finding | Risk |
|---|---------|------|
| 1 | `handleSessionToggle` in dashboard properly calls `invoke("open_overlay")` with error rollback | Low |
| 2 | 150ms WebView2 init sleep is a fragile workaround for Windows blank-window issue | Medium |
| 3 | `SessionRoot` wraps overlay with `AuthProvider` — auth context is available | None |
| 4 | `SessionApp` has no auth guard — renders without checking authentication (works offline) | Design choice |
| 5 | **Overlay is missing `always_on_top(true)`** — will not float above other apps | **Critical gap** |
| 6 | Both windows share `localStorage` (same `tauri://localhost/` origin) but don't sync React state | Low |

**Call chain**: Dashboard button → `handleSessionToggle()` → `invoke("open_overlay")` → Rust `open_overlay` → `show_overlay_window` → `create_overlay_window` (if needed) → `position_window_top_center` → 150ms sleep → `win.show()` + `win.set_focus()` → hides dashboard.

**Fix plan**:
1. Add `.always_on_top(true)` to `WebviewWindowBuilder` in `create_overlay_window`
2. Increase init delay to 300ms on Windows (`#[cfg(target_os = "windows")]`)
3. Ensure `on_window_event` CloseRequested handler calls `window.hide()` + re-shows dashboard
4. Add `move_window` support for `"overlay"` window label (not just `"main"`)

**Alternatives considered**:
- **Frontend-driven overlay window creation**: Rejected — Rust-side creation provides better control over native window properties and timing.
- **Pre-created hidden overlay window on app startup**: Considered — would eliminate creation latency but wastes memory. Deferred to future optimization.

## 10. WASAPI Loopback Audio Pipeline

**Decision**: The WASAPI loopback audio capture is fully implemented in `src-tauri/src/speaker/`. The remaining work is wiring the frontend `useSystemAudio` hook to the overlay's Transcript tab for real-time display.

**Rationale**: The Rust-side capture pipeline (WASAPI loopback → VAD → base64 WAV → Tauri event) and the frontend hook (`useSystemAudio` → `/api/transcribe` → text) are both complete. No new audio capture code is needed — only UI integration.

**Existing implementation** (verified in codebase):

| Layer | File | Status |
|-------|------|--------|
| Rust WASAPI capture | `src-tauri/src/speaker/windows.rs` (328 lines) | Complete — `SpeakerInput`, `SpeakerStream`, loopback device auto-detection |
| Rust platform wrapper | `src-tauri/src/speaker/mod.rs` (113 lines) | Complete — `SpeakerInput`/`SpeakerStream` traits |
| Rust Tauri commands | `src-tauri/src/speaker/commands.rs` (510 lines) | Complete — `start_speaker_capture`, `stop_speaker_capture`, VAD config, device listing |
| Frontend hook | `src/hooks/useSystemAudio.ts` (338 lines) | Complete — listens to Tauri events, sends to `/api/transcribe`, returns transcription text |
| Backend transcription | `backend/routers/transcribe.py` | Exists — receives audio, returns text |

**Remaining work**:
- Wire `useSystemAudio` output (transcription text) to a Transcript tab/panel in the overlay `SessionApp` component
- Add a toggle button in the overlay to start/stop system audio capture
- Ensure the `toggle_system_audio` shortcut action triggers `invoke("start_speaker_capture")` / `invoke("stop_speaker_capture")`

**Key architecture**: The audio never leaves the machine. WASAPI loopback captures the audio → VAD detects speech → base64 WAV sent via Tauri event to frontend → frontend POSTs to local FastAPI backend at `localhost:8000/api/transcribe` → transcription text returned → displayed in overlay.

## 11. Dashboard Page Removal

**Decision**: Remove three dashboard pages (Cost Analytics, Audio, System Prompts) from routes, sidebar navigation, and page components.

**Rationale**: Per spec clarification, these pages are being absorbed elsewhere: (1) Cost Analytics loses its dedicated page but cost tracking remains in the backend; (2) Audio settings are subsumed by the overlay's Transcript tab controls; (3) System Prompts are subsumed by the Modes system.

**Routes to remove** (from `src/routes/index.tsx`):
- `/system-prompts` → `SystemPrompts` component
- `/cost-analytics` → `CostAnalytics` component
- `/audio` → `Audio` component

**Sidebar entries to remove** (from dashboard layout sidebar):
- "System Prompts" navigation item
- "Cost Analytics" navigation item
- "Audio" navigation item

**Pages to keep**: /dashboard, /chats, /chats/view/:id, /shortcuts, /settings, /responses, /api-keys, /modes, /traces, /profile, /dev-space

**Impact**: Low risk — no other features depend on these pages. Backend endpoints remain for API compatibility.
