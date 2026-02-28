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
#[derive(Debug, Clone, Serialize)]
pub struct MonitorInfo {
    pub label: String,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

/// Lists all available monitors without capturing them.
#[tauri::command]
pub fn list_monitors() -> Result<Vec<MonitorInfo>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Failed to enumerate monitors: {}", e))?;

    let mut result = Vec::new();
    for (i, monitor) in monitors.iter().enumerate() {
        result.push(MonitorInfo {
            label: format!("monitor-{}", i),
            name: if monitor.name().is_empty() {
                format!("Display {}", i + 1)
            } else {
                monitor.name().to_string()
            },
            x: monitor.x(),
            y: monitor.y(),
            width: monitor.width(),
            height: monitor.height(),
            is_primary: monitor.is_primary(),
        });
    }
    Ok(result)
}

/// Captures a full monitor screenshot (stealth — no overlay window) and returns base64-encoded JPEG.
/// The monitor is identified by its index (0-based).
#[tauri::command]
pub async fn capture_monitor_screenshot(monitor_index: u32) -> Result<String, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Failed to enumerate monitors: {}", e))?;
    let monitor = monitors
        .get(monitor_index as usize)
        .ok_or_else(|| format!("Monitor index {} out of range (found {})", monitor_index, monitors.len()))?;

    let img = monitor
        .capture_image()
        .map_err(|e| format!("Failed to capture monitor {}: {}", monitor_index, e))?;

    let dynamic_img = DynamicImage::ImageRgba8(img);

    // Resize to max 1280px on longest side for fast API transmission
    let (w, h) = (dynamic_img.width(), dynamic_img.height());
    let max_dim = 1280u32;
    let resized = if w > max_dim || h > max_dim {
        let scale = max_dim as f64 / w.max(h) as f64;
        let nw = (w as f64 * scale).round() as u32;
        let nh = (h as f64 * scale).round() as u32;
        dynamic_img.resize(nw, nh, image::imageops::FilterType::CatmullRom)
    } else {
        dynamic_img
    };

    // Encode as JPEG (quality 85) for smaller payload
    let mut buf = Cursor::new(Vec::new());
    let rgb = resized.to_rgb8();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, 85);
    rgb.write_with_encoder(encoder)
        .map_err(|e| format!("Failed to encode JPEG: {}", e))?;

    let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
    Ok(b64)
}

/// Captures the monitor that the overlay (session) window is currently on.
/// Detects which monitor by matching the overlay window's position against monitor bounds.
/// Returns base64-encoded JPEG.
#[tauri::command]
pub async fn capture_overlay_monitor(app: AppHandle) -> Result<String, String> {
    let window = app
        .get_webview_window("overlay")
        .ok_or_else(|| "Overlay window not found".to_string())?;

    // Get the center point of the overlay window
    let pos = window
        .outer_position()
        .map_err(|e| format!("Failed to get window position: {}", e))?;
    let size = window
        .outer_size()
        .map_err(|e| format!("Failed to get window size: {}", e))?;

    let center_x = pos.x + (size.width as i32 / 2);
    let center_y = pos.y + (size.height as i32 / 2);

    let monitors = xcap::Monitor::all()
        .map_err(|e| format!("Failed to enumerate monitors: {}", e))?;

    // Find the monitor whose bounds contain the center of the overlay window
    let monitor = monitors
        .iter()
        .find(|m| {
            let mx = m.x();
            let my = m.y();
            let mw = m.width() as i32;
            let mh = m.height() as i32;
            center_x >= mx && center_x < mx + mw && center_y >= my && center_y < my + mh
        })
        .or_else(|| monitors.first()) // fallback to first monitor
        .ok_or_else(|| "No monitors found".to_string())?;

    let img = monitor
        .capture_image()
        .map_err(|e| format!("Failed to capture monitor: {}", e))?;

    let dynamic_img = DynamicImage::ImageRgba8(img);

    // Resize to max 1280px on longest side for fast API transmission
    let (w, h) = (dynamic_img.width(), dynamic_img.height());
    let max_dim = 1280u32;
    let resized = if w > max_dim || h > max_dim {
        let scale = max_dim as f64 / w.max(h) as f64;
        let nw = (w as f64 * scale).round() as u32;
        let nh = (h as f64 * scale).round() as u32;
        dynamic_img.resize(nw, nh, image::imageops::FilterType::CatmullRom)
    } else {
        dynamic_img
    };

    // Encode as JPEG (quality 85) for smaller payload — ~5x smaller than PNG
    let mut buf = Cursor::new(Vec::new());
    let rgb = resized.to_rgb8();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, 85);
    rgb.write_with_encoder(encoder)
        .map_err(|e| format!("Failed to encode JPEG: {}", e))?;

    let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
    Ok(b64)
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
            name: if monitor.name().is_empty() {
                format!("Display {}", i + 1)
            } else {
                monitor.name().to_string()
            },
            x,
            y,
            width,
            height,
            is_primary: monitor.is_primary(),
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
