// Screen capture commands for multi-monitor screenshot selection.
// Implements start_screen_capture, capture_selected_area, close_overlay_window
// per contracts/rust-commands.md.

use std::collections::HashMap;
use std::io::Cursor;
use std::sync::Mutex;

use base64::Engine;
use image::DynamicImage;
use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// Managed state storing captured monitor images keyed by overlay window label.
pub struct CaptureState(pub Mutex<HashMap<String, DynamicImage>>);

impl Default for CaptureState {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

/// Monitor info returned to the frontend after capture initiation.
#[derive(Debug, Serialize)]
pub struct MonitorInfo {
    pub label: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// Initiates multi-monitor screen capture by creating transparent overlay windows.
#[tauri::command]
pub async fn start_screen_capture(
    app: AppHandle,
    state: tauri::State<'_, CaptureState>,
) -> Result<Vec<MonitorInfo>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Failed to enumerate monitors: {}", e))?;

    let mut monitor_infos = Vec::new();

    let mut captures = state
        .0
        .lock()
        .map_err(|e| format!("Failed to lock capture state: {}", e))?;
    captures.clear();

    for (i, monitor) in monitors.iter().enumerate() {
        let label = format!("capture-overlay-{}", i);

        // Capture the full monitor image
        let img = monitor
            .capture_image()
            .map_err(|e| format!("Failed to capture monitor {}: {}", i, e))?;
        let dynamic_img = DynamicImage::ImageRgba8(img);

        let x = monitor.x();
        let y = monitor.y();
        let width = monitor.width();
        let height = monitor.height();

        captures.insert(label.clone(), dynamic_img);

        // Create transparent overlay window at monitor position/size
        let _win = WebviewWindowBuilder::new(
            &app,
            &label,
            tauri::WebviewUrl::App(format!("/capture?monitor={}", label).into()),
        )
        .title("")
        .position(x as f64, y as f64)
        .inner_size(width as f64, height as f64)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible(true)
        .build()
        .map_err(|e| format!("Failed to create capture overlay {}: {}", i, e))?;

        monitor_infos.push(MonitorInfo {
            label,
            x,
            y,
            width,
            height,
        });
    }

    Ok(monitor_infos)
}

/// Crops a selected region from a previously captured monitor image and returns base64-encoded PNG.
#[tauri::command]
pub async fn capture_selected_area(
    state: tauri::State<'_, CaptureState>,
    monitor_label: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
) -> Result<String, String> {
    if width < 10 || height < 10 {
        return Err("Selection too small (minimum 10×10)".to_string());
    }

    let captures = state
        .0
        .lock()
        .map_err(|e| format!("Failed to lock capture state: {}", e))?;

    let img = captures
        .get(&monitor_label)
        .ok_or_else(|| format!("No capture found for monitor '{}'", monitor_label))?;

    let cropped = img.crop_imm(x, y, width, height);

    // Encode as PNG → base64
    let mut buf = Cursor::new(Vec::new());
    cropped
        .write_to(&mut buf, image::ImageFormat::Png)
        .map_err(|e| format!("Failed to encode PNG: {}", e))?;

    let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
    Ok(b64)
}

/// Destroys a capture overlay window after selection is complete or cancelled.
#[tauri::command]
pub fn close_overlay_window(app: AppHandle, label: String) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(&label) {
        win.destroy()
            .map_err(|e| format!("Failed to destroy window '{}': {}", label, e))?;
    }

    // Clean up stored capture image
    if let Some(state) = app.try_state::<CaptureState>() {
        if let Ok(mut captures) = state.0.lock() {
            captures.remove(&label);
        }
    }

    Ok(())
}
