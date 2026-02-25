# Rust Command Contracts

**Feature**: 002-cluely-parity | **Date**: 2026-02-24 (updated 2026-02-26)

All commands are invoked from the frontend via `invoke("command_name", { args })` and registered in `lib.rs` via `.invoke_handler(tauri::generate_handler![...])`.

---

## Module: `window.rs`

### `set_window_height`

Resizes the main overlay window height while keeping width fixed at 600px.

```rust
#[tauri::command]
pub fn set_window_height(app: tauri::AppHandle, height: u32) -> Result<(), String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `height` | `u32` | Target height in logical pixels (54 for collapsed, ~600 for expanded) |

**Behavior**:
- Gets the `"main"` webview window
- Calls `window.set_size(LogicalSize::new(600.0, height as f64))`
- Returns `Err` if window not found

**Frontend usage**: `invoke("set_window_height", { height: 54 })` or `invoke("set_window_height", { height: 600 })`

---

### `open_dashboard`

Opens the dashboard window, creating it if it doesn't exist or showing it if hidden.

```rust
#[tauri::command]
pub fn open_dashboard(app: tauri::AppHandle) -> Result<(), String>
```

**Behavior**:
- If `"dashboard"` window exists: `window.show()` + `window.set_focus()`
- If not: Creates via `WebviewWindowBuilder::new(app, "dashboard", ...)` with:
  - URL: `index.html`
  - Size: 1200×800
  - `content_protected(true)`
  - `on_window_event`: intercept `CloseRequested` → `window.hide()` (preserve React state)

---

### `toggle_dashboard`

Toggles dashboard window visibility.

```rust
#[tauri::command]
pub fn toggle_dashboard(app: tauri::AppHandle) -> Result<(), String>
```

**Behavior**:
- If dashboard exists and is visible: `window.hide()`
- If dashboard exists and is hidden: `window.show()` + `window.set_focus()`
- If dashboard doesn't exist: Create and show

---

### `position_window_top_center`

Positions the main overlay at top-center of the primary monitor.

```rust
#[tauri::command]
pub fn position_window_top_center(app: tauri::AppHandle) -> Result<(), String>
```

**Behavior**:
- Gets primary monitor dimensions via `window.current_monitor()`
- Calculates `x = (monitor_width - 600) / 2`, `y = 0`
- Calls `window.set_position(LogicalPosition::new(x, y))`

---

### `move_window`

Moves the main overlay window by a relative offset.

```rust
#[tauri::command]
pub fn move_window(app: tauri::AppHandle, dx: i32, dy: i32) -> Result<(), String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `dx` | `i32` | Horizontal offset in pixels (positive = right) |
| `dy` | `i32` | Vertical offset in pixels (positive = down) |

**Behavior**:
- Gets current position via `window.outer_position()`
- Adds offset: `new_x = current_x + dx`, `new_y = current_y + dy`
- Calls `window.set_position(LogicalPosition::new(new_x, new_y))`

**Note (updated 2026-02-26)**: `move_window` MUST also support `"overlay"` window label. The command should accept an optional `target` parameter (defaults to `"main"`).

---

### `show_overlay_window`

Creates (if needed) and shows the overlay session window. This is the P0 fix target.

```rust
fn show_overlay_window(app: &AppHandle) -> Result<(), String>
```

**Behavior**:
1. Checks if `"overlay"` window exists via `app.get_webview_window("overlay")`
2. If exists: `window.show()` + `window.set_focus()`
3. If not: calls `create_overlay_window(app)` with:
   - Label: `"overlay"`, URL: `/`
   - Size: 560×620, min 480×500
   - `decorations(true)`, `resizable(true)`, `content_protected(true)`
   - **`always_on_top(true)`** — CRITICAL, was missing
   - `visible(false)` — starts hidden
   - Close handler: intercepts `CloseRequested` → `window.hide()` + re-show dashboard
4. Calls `position_window_top_center(&win, 54)` to position below main bar
5. **Sleeps 300ms** (Windows) to let WebView2 initialize (increased from 150ms)
6. Calls `win.show()` + `win.set_focus()`
7. Hides dashboard window

**Frontend usage**: Called via `invoke("open_overlay")` which delegates to this function.

---

### `close_overlay`

Hides the overlay session window (does not destroy it).

```rust
#[tauri::command]
pub fn close_overlay(app: tauri::AppHandle) -> Result<(), String>
```

**Behavior**:
- Gets `"overlay"` window, calls `window.hide()`
- Re-shows dashboard window via `open_dashboard`

---

## Module: `shortcuts.rs`

### `update_shortcuts`

Unregisters all existing shortcuts and registers new ones from the provided config.

```rust
#[tauri::command]
pub fn update_shortcuts(
    app: tauri::AppHandle,
    state: tauri::State<'_, RegisteredShortcuts>,
    config: ShortcutsConfig,
) -> Result<(), String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `config` | `ShortcutsConfig` | JSON object mapping action names to key combinations |

**`ShortcutsConfig` schema** (from frontend):
```json
{
  "toggle_window": "Ctrl+\\",
  "toggle_dashboard": "Ctrl+Shift+D",
  "focus_input": "Ctrl+Shift+I",
  "move_window_up": "Ctrl+Up",
  "move_window_down": "Ctrl+Down",
  "move_window_left": "Ctrl+Left",
  "move_window_right": "Ctrl+Right",
  "toggle_recording": "Ctrl+Shift+R",
  "screenshot": "Ctrl+Shift+S",
  "toggle_system_audio": "Ctrl+Shift+A",
  "toggle_keep_engaged": "Ctrl+K"
}
```

**`RegisteredShortcuts` managed state**:
```rust
pub struct RegisteredShortcuts(pub Mutex<HashMap<String, String>>);
// Maps shortcut_string → action_name for handler dispatch
```

**Behavior**:
1. Calls `app.global_shortcut().unregister_all()`
2. Clears `RegisteredShortcuts` HashMap
3. For each `(action, key_combo)` in config:
   - Parses `key_combo` into shortcut
   - Registers via `app.global_shortcut().on_shortcut(shortcut, handler)`
   - Inserts `(shortcut_string, action)` into `RegisteredShortcuts`
4. Returns `Err` if any registration fails (partial registration is rolled back)

---

### `set_app_icon_visibility`

Hides or shows the application from taskbar/dock.

```rust
#[tauri::command]
pub fn set_app_icon_visibility(app: tauri::AppHandle, visible: bool) -> Result<(), String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `visible` | `bool` | `true` = show in taskbar/dock, `false` = hide |

**Platform behavior**:
- **Windows**: `window.set_skip_taskbar(!visible)` on `"main"` window
- **macOS**: `app.set_activation_policy(Regular)` for visible, `app.set_activation_policy(Accessory)` for hidden

---

## Module: `capture.rs`

### `start_screen_capture`

Initiates multi-monitor screen capture by creating transparent overlay windows.

```rust
#[tauri::command]
pub async fn start_screen_capture(
    app: tauri::AppHandle,
    state: tauri::State<'_, CaptureState>,
) -> Result<Vec<MonitorInfo>, String>
```

**Returns**: `Vec<MonitorInfo>` — list of monitors with labels for the created overlay windows.

```rust
pub struct MonitorInfo {
    pub label: String,      // "capture-overlay-0", "capture-overlay-1"
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

pub struct CaptureState(pub Mutex<HashMap<String, DynamicImage>>);
```

**Behavior**:
1. Calls `xcap::Monitor::all()` to enumerate monitors
2. For each monitor:
   - Captures full image via `monitor.capture_image()`
   - Stores in `CaptureState` HashMap keyed by label
   - Creates transparent overlay window at monitor position/size via `WebviewWindowBuilder`
   - Window properties: transparent, decorations=false, always_on_top, skip_taskbar, NOT content_protected
3. Returns monitor info array for frontend to display selection UI

---

### `capture_selected_area`

Crops a selected region from a previously captured monitor image and returns base64-encoded PNG.

```rust
#[tauri::command]
pub async fn capture_selected_area(
    state: tauri::State<'_, CaptureState>,
    monitor_label: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
) -> Result<String, String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `monitor_label` | `String` | Label of the capture overlay window (e.g., "capture-overlay-0") |
| `x` | `u32` | Selection start X (pixels from monitor origin) |
| `y` | `u32` | Selection start Y |
| `width` | `u32` | Selection width (minimum 10) |
| `height` | `u32` | Selection height (minimum 10) |

**Returns**: Base64-encoded PNG string of the cropped region.

**Behavior**:
1. Retrieves stored image from `CaptureState` by `monitor_label`
2. Crops to `(x, y, width, height)` rect
3. Encodes cropped image as PNG → base64 string
4. Returns base64 string

---

### `close_overlay_window`

Destroys a capture overlay window after selection is complete or cancelled.

```rust
#[tauri::command]
pub fn close_overlay_window(app: tauri::AppHandle, label: String) -> Result<(), String>
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `label` | `String` | Window label to close (e.g., "capture-overlay-0") |

---

## Module: `lib.rs` (modified)

### Managed State Registration

```rust
fn run() {
    tauri::Builder::default()
        .manage(AudioState::default())           // EXISTING
        .manage(RegisteredShortcuts::default())   // NEW
        .manage(CaptureState::default())          // NEW
        .plugin(tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    shortcuts::handle_shortcut_action(app, shortcut);
                }
            })
            .build())
        .invoke_handler(tauri::generate_handler![
            // EXISTING speaker commands...
            // NEW window commands
            window::set_window_height,
            window::open_dashboard,
            window::toggle_dashboard,
            window::position_window_top_center,
            window::move_window,
            // NEW shortcut commands
            shortcuts::update_shortcuts,
            shortcuts::set_app_icon_visibility,
            // NEW capture commands
            capture::start_screen_capture,
            capture::capture_selected_area,
            capture::close_overlay_window,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

---

## Backend API Contracts

### `POST /api/modes` — Create custom mode

**Request**:
```json
{
  "name": "Custom Mode",
  "description": "My custom mode",
  "system_prompt_id": "uuid-or-null",
  "quick_actions": [
    {"id": "action-1", "label": "My Action", "prompt": "Do something", "icon": "sparkles"}
  ]
}
```

**Response** (201):
```json
{
  "id": "generated-uuid",
  "user_id": "from-jwt",
  "name": "Custom Mode",
  "description": "My custom mode",
  "system_prompt_id": "uuid-or-null",
  "quick_actions": [...],
  "is_built_in": false,
  "is_active": true,
  "sort_order": 4,
  "created_at": "2026-02-24T...",
  "updated_at": "2026-02-24T..."
}
```

### `GET /api/modes` — List user's modes

**Response** (200):
```json
[
  { "id": "mode-interview", "name": "Interview", "is_built_in": true, ... },
  { "id": "mode-sales", "name": "Sales", "is_built_in": true, ... },
  { "id": "mode-student", "name": "Student", "is_built_in": true, ... },
  { "id": "mode-general", "name": "General", "is_built_in": true, ... },
  { "id": "custom-uuid", "name": "Custom Mode", "is_built_in": false, ... }
]
```

### `PUT /api/modes/{mode_id}` — Update custom mode

Only non-built-in modes can have name/description/quick_actions updated. Built-in modes can only have `is_active` and `sort_order` updated.

### `DELETE /api/modes/{mode_id}` — Delete custom mode

Only non-built-in modes. Returns 403 for built-in modes.

### `POST /api/chat/completions` — Modified

Existing endpoint. Add optional `mode` field to request body:
```json
{
  "provider_key": "openai",
  "model": "gpt-4o",
  "messages": [...],
  "system_prompt": "...",
  "api_key": "...",
  "response_length": "short",
  "language": "English",
  "mode": "interview"
}
```

The `response_length` and `language` fields modify the system prompt prefix. The `mode` field is stored on the conversation for filtering.
