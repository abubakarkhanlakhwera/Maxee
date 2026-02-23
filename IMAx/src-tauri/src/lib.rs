use tauri::{AppHandle, Manager, Runtime, WebviewWindow, WebviewWindowBuilder};

// ─── Session (floating) window ───────────────────────────────────────

/// Create the floating session window if it doesn't exist.
fn create_session_window<R: Runtime>(app: &AppHandle<R>) -> Result<WebviewWindow<R>, tauri::Error> {
    let builder = WebviewWindowBuilder::new(
        app,
        "session",
        tauri::WebviewUrl::App("/session".into()),
    )
    .title("IMAx - Session")
    .inner_size(620.0, 520.0)
    .min_inner_size(400.0, 300.0)
    .center()
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .content_protected(true)
    .shadow(false)
    .visible(false);

    let window = builder.build()?;

    // Hide on close instead of destroying
    let w = window.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = w.hide();
        }
    });

    Ok(window)
}

/// Show (or create & show) the floating session window.
fn show_session_window<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("session") {
        win.show().map_err(|e| e.to_string())?;
        win.set_focus().map_err(|e| e.to_string())?;
    } else {
        let win = create_session_window(app).map_err(|e| e.to_string())?;
        win.show().map_err(|e| e.to_string())?;
        win.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ─── Tauri commands ──────────────────────────────────────────────────

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn open_session(app: AppHandle) -> Result<(), String> {
    show_session_window(&app)
}

#[tauri::command]
fn close_session(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("session") {
        win.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_always_on_top(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    window
        .set_always_on_top(enabled)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_app_icon_visibility(_visible: bool) -> Result<(), String> {
    // Stub — taskbar icon visibility is OS-specific; no-op on Windows for now
    Ok(())
}

#[tauri::command]
fn update_shortcuts(_config: serde_json::Value) -> Result<(), String> {
    // Stub — shortcut registration can be added later
    Ok(())
}

#[tauri::command]
fn exit_app(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

// ─── Entry point ─────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            open_session,
            close_session,
            set_always_on_top,
            set_app_icon_visibility,
            update_shortcuts,
            exit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
