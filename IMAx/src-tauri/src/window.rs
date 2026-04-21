// Window management commands for maxee overlay and dashboard windows.
// Implements set_window_height, open_dashboard, toggle_dashboard,
// position_window_top_center, move_window, toggle_maximize_overlay per contracts/rust-commands.md.

use tauri::{AppHandle, Manager, WebviewWindowBuilder};

fn set_runtime_window_icon(window: &tauri::WebviewWindow) {
    let png_bytes = include_bytes!("../icons/128x128.png");
    let decoded = match image::load_from_memory(png_bytes) {
        Ok(img) => img,
        Err(e) => {
            eprintln!("[maxee] Failed to decode runtime icon PNG in window module: {}", e);
            return;
        }
    };

    let rgba = decoded.to_rgba8();
    let (width, height) = rgba.dimensions();
    let icon = tauri::image::Image::new_owned(rgba.into_raw(), width, height);
    if let Err(e) = window.set_icon(icon) {
        eprintln!("[maxee] Failed to set runtime window icon in window module: {}", e);
    }
}

/// Resizes the overlay session window height while keeping width fixed at 560px.
#[tauri::command]
pub fn set_window_height(app: AppHandle, height: u32) -> Result<(), String> {
    let window = app
        .get_webview_window("overlay")
        .ok_or_else(|| "Overlay window not found".to_string())?;
    window
        .set_size(tauri::LogicalSize::new(560.0, height as f64))
        .map_err(|e| format!("Failed to set window size: {}", e))
}

/// Opens the dashboard window, creating it if it doesn't exist or showing it if hidden.
#[tauri::command]
pub fn open_dashboard(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("dashboard") {
        set_runtime_window_icon(&win);
        win.show()
            .map_err(|e| format!("Failed to show dashboard: {}", e))?;
        if let Err(e) = win.set_focus() {
            eprintln!("[maxee] Warning: failed to focus dashboard window: {}", e);
        }
    } else {
        let win = WebviewWindowBuilder::new(
            &app,
            "dashboard",
            tauri::WebviewUrl::App("index.html".into()),
        )
        .title("maxee - Dashboard")
        .inner_size(1200.0, 800.0)
        .minimizable(true)
        .maximizable(true)
        .content_protected(true)
        .visible(true)
        .build()
        .map_err(|e| format!("Failed to create dashboard: {}", e))?;

        set_runtime_window_icon(&win);

        // Hide on close instead of destroying (preserves React state)
        let w = win.clone();
        win.on_window_event(move |event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = w.hide();
            }
        });

        if let Err(e) = win.set_focus() {
            eprintln!("[maxee] Warning: failed to focus dashboard window: {}", e);
        }
    }
    Ok(())
}

/// Toggles dashboard window visibility.
#[tauri::command]
pub fn toggle_dashboard(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("dashboard") {
        if win.is_visible().unwrap_or(false) {
            win.hide()
                .map_err(|e| format!("Failed to hide dashboard: {}", e))?;
        } else {
            win.show()
                .map_err(|e| format!("Failed to show dashboard: {}", e))?;
            if let Err(e) = win.set_focus() {
                eprintln!("[maxee] Warning: failed to focus dashboard window: {}", e);
            }
        }
    } else {
        // Dashboard doesn't exist yet — create and show it
        open_dashboard(app)?;
    }
    Ok(())
}

/// Positions the overlay session window at top-center of the primary monitor.
#[tauri::command]
pub fn position_window_top_center(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("overlay")
        .ok_or_else(|| "Overlay window not found".to_string())?;

    let monitor = window
        .current_monitor()
        .map_err(|e| format!("Failed to get current monitor: {}", e))?
        .ok_or_else(|| "No monitor found".to_string())?;

    let monitor_size = monitor.size();
    let window_size = window
        .outer_size()
        .map_err(|e| format!("Failed to get window size: {}", e))?;
    let x = (monitor_size.width as i32 - window_size.width as i32) / 2;

    window
        .set_position(tauri::LogicalPosition::new(x as f64, 0.0))
        .map_err(|e| format!("Failed to set position: {}", e))
}

/// Moves a window by a relative offset. Defaults to "overlay", also supports "dashboard".
#[tauri::command]
pub fn move_window(app: AppHandle, dx: i32, dy: i32, target: Option<String>) -> Result<(), String> {
    let label = target.unwrap_or_else(|| "overlay".to_string());
    let window = app
        .get_webview_window(&label)
        .ok_or_else(|| format!("Window '{}' not found", label))?;

    let current_pos = window
        .outer_position()
        .map_err(|e| format!("Failed to get window position: {}", e))?;

    let new_x = current_pos.x + dx;
    let new_y = current_pos.y + dy;

    window
        .set_position(tauri::PhysicalPosition::new(new_x, new_y))
        .map_err(|e| format!("Failed to set position: {}", e))
}

/// Toggles the overlay window between maximized and normal state.
#[tauri::command]
pub fn toggle_maximize_overlay(app: AppHandle) -> Result<bool, String> {
    let window = app
        .get_webview_window("overlay")
        .ok_or_else(|| "Overlay window not found".to_string())?;

    let is_maximized = window
        .is_maximized()
        .map_err(|e| format!("Failed to check maximized state: {}", e))?;

    if is_maximized {
        window
            .unmaximize()
            .map_err(|e| format!("Failed to unmaximize: {}", e))?;
    } else {
        window
            .maximize()
            .map_err(|e| format!("Failed to maximize: {}", e))?;
    }

    Ok(!is_maximized)
}
