use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow, WebviewWindowBuilder};
use tokio::task::JoinHandle;

mod speaker;
mod window;
mod shortcuts;
mod capture;

use speaker::VadConfig;
use tauri_plugin_global_shortcut::ShortcutState;

// ─── Audio State (managed by Tauri) ──────────────────────────────────

pub struct AudioState {
    pub stream_task: Arc<Mutex<Option<JoinHandle<()>>>>,
    pub vad_config: Arc<Mutex<VadConfig>>,
    pub is_capturing: Arc<Mutex<bool>>,
}

pub struct DeepLinkState {
    pub pending_urls: Arc<Mutex<Vec<String>>>,
}

fn is_allowed_deep_link(url: &str) -> bool {
    // Only accept the auth callback deep link shape used by desktop OAuth.
    // Everything else is ignored to reduce unsolicited deep-link surface.
    let lower = url.to_ascii_lowercase();
    lower.starts_with("imax://auth/callback")
}

fn set_runtime_window_icon<R: Runtime>(window: &WebviewWindow<R>) {
    let png_bytes = include_bytes!("../icons/128x128.png");
    let decoded = match image::load_from_memory(png_bytes) {
        Ok(img) => img,
        Err(e) => {
            eprintln!("[maxee] Failed to decode runtime icon PNG: {}", e);
            return;
        }
    };

    let rgba = decoded.to_rgba8();
    let (width, height) = rgba.dimensions();
    let icon = tauri::image::Image::new_owned(rgba.into_raw(), width, height);

    if let Err(e) = window.set_icon(icon) {
        eprintln!("[maxee] Failed to set runtime window icon: {}", e);
    }
}

impl Default for AudioState {
    fn default() -> Self {
        Self {
            stream_task: Arc::new(Mutex::new(None)),
            vad_config: Arc::new(Mutex::new(VadConfig::default())),
            is_capturing: Arc::new(Mutex::new(false)),
        }
    }
}

impl Default for DeepLinkState {
    fn default() -> Self {
        Self {
            pending_urls: Arc::new(Mutex::new(Vec::new())),
        }
    }
}

// ─── Overlay (session) window ────────────────────────────────────────

/// Pre-create the overlay session window (hidden). Called once during setup
/// so that WebView2 is fully initialized before the user ever clicks
/// "Start maxee". This eliminates the blank-window race on Windows.
fn precreate_overlay_window<R: Runtime>(app: &AppHandle<R>) -> Result<WebviewWindow<R>, String> {
    eprintln!("[maxee] Pre-creating overlay session window (hidden)...");

    let window = WebviewWindowBuilder::new(
        app,
        "overlay",
        tauri::WebviewUrl::App("/".into()),
    )
    .title("maxee - Session")
    .inner_size(560.0, 620.0)
    .min_inner_size(480.0, 500.0)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .minimizable(false)
    .resizable(true)
    .content_protected(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .center()
    .visible(false) // Hidden until "Start maxee" pressed
    .build()
    .map_err(|e| {
        eprintln!("[maxee] Failed to pre-create overlay: {}", e);
        e.to_string()
    })?;

    // Apply icon explicitly at runtime so taskbar/title icon always reflects
    // the latest generated icon asset on Windows.
    set_runtime_window_icon(&window);

    // Hide on close instead of destroying (preserves React state).
    // Re-show the dashboard so the user isn't left with zero visible windows.
    let w = window.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = w.hide();
            // Re-show dashboard window
            if let Some(dash) = w.app_handle().get_webview_window("dashboard") {
                let _ = dash.show();
                let _ = dash.set_focus();
            }
        }
    });

    eprintln!("[maxee] Overlay window pre-created successfully (hidden)");
    Ok(window)
}

/// Show the overlay session window.
/// On Windows the window was already pre-created at startup, so we just
/// show + focus it. If it somehow doesn't exist yet, we create it on
/// the fly and give WebView2 a moment.
fn show_overlay_window<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("overlay") {
        // Window already exists (pre-created or from a previous session).
        eprintln!("[maxee] Showing pre-existing overlay window...");
        set_runtime_window_icon(&win);
        win.show().map_err(|e| format!("Failed to show overlay: {}", e))?;
        if let Err(e) = win.set_focus() {
            eprintln!("[maxee] Warning: failed to focus overlay window: {}", e);
        }
    } else {
        // Fallback: create on the fly (shouldn't normally happen).
        eprintln!("[maxee] Overlay window missing, creating on the fly...");
        let win = precreate_overlay_window(app)?;

        // Brief pause for WebView2 init on first-time creation only.
        std::thread::sleep(std::time::Duration::from_millis(300));

        win.show().map_err(|e| format!("Failed to show overlay: {}", e))?;
        if let Err(e) = win.set_focus() {
            eprintln!("[maxee] Warning: failed to focus overlay window: {}", e);
        }
    }

    // Hide the dashboard now that overlay is visible
    if let Some(dash_win) = app.get_webview_window("dashboard") {
        let _ = dash_win.hide();
    }

    Ok(())
}

// ─── Tauri commands ──────────────────────────────────────────────────

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn open_overlay(app: AppHandle) -> Result<(), String> {
    show_overlay_window(&app)
}

#[tauri::command]
fn close_overlay(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("overlay") {
        win.hide().map_err(|e| e.to_string())?;
    }
    // Restore the dashboard window
    if let Some(dash_win) = app.get_webview_window("dashboard") {
        dash_win.show().map_err(|e| format!("Failed to show dashboard: {}", e))?;
        if let Err(e) = dash_win.set_focus() {
            eprintln!("[maxee] Warning: failed to focus dashboard window: {}", e);
        }
    } else {
        // Dashboard was destroyed — recreate it
        window::open_dashboard(app)?;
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
fn exit_app(app: AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn consume_pending_deep_links(state: tauri::State<DeepLinkState>) -> Vec<String> {
    match state.pending_urls.lock() {
        Ok(mut urls) => {
            let out = urls.clone();
            urls.clear();
            out
        }
        Err(_) => Vec::new(),
    }
}

// ─── Entry point ─────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Build in stages so the single-instance plugin can be added conditionally.
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        shortcuts::handle_shortcut_action(app, shortcut);
                    }
                })
                .build(),
        );

    // Single-instance: keep enabled for desktop builds so OS-triggered
    // deep links are forwarded to the already-running process instead of
    // launching a second app window on every OAuth callback sign-in.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
        let urls: Vec<String> = argv
            .iter()
            .filter(|arg| is_allowed_deep_link(arg))
            .cloned()
            .collect();

        let _ = window::open_dashboard(app.clone());
        if let Some(win) = app.get_webview_window("dashboard") {
            let _ = win.show();
            let _ = win.set_focus();
            if !urls.is_empty() {
                if let Ok(mut pending) = app.state::<DeepLinkState>().pending_urls.lock() {
                    pending.extend(urls.clone());
                }
                let _ = win.emit("deep-link-received", &urls);
            }
        }
    }));

    builder
        .setup(|app| {
            // Dashboard is the initial window (label "dashboard", from tauri.conf.json).
            // It opens centered and the user authenticates here first.

            if let Some(dashboard) = app.get_webview_window("dashboard") {
                set_runtime_window_icon(&dashboard);
            }

            // Pre-create the overlay session window (hidden) so WebView2 is ready
            // before the user ever clicks "Start maxee". This avoids the blank-window
            // race condition on Windows where WebView2 needs time to initialize.
            let app_handle = app.handle().clone();
            if let Err(e) = precreate_overlay_window(&app_handle) {
                eprintln!("[maxee] Warning: could not pre-create overlay: {}", e);
                // Non-fatal — show_overlay_window will create on-the-fly as fallback
            }

            // Spawn backend health-check task.
            // Production desktop uses the Vercel backend, so this checks the
            // deployed host instead of assuming a local FastAPI process exists.
            let health_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                use std::sync::atomic::{AtomicBool, Ordering};
                use std::sync::Arc;
                let was_online = Arc::new(AtomicBool::new(true));

                loop {
                    tokio::time::sleep(std::time::Duration::from_secs(5)).await;

                    let online = tokio::net::TcpStream::connect("im-ax-001.vercel.app:443")
                        .await
                        .is_ok();

                    let prev = was_online.swap(online, Ordering::Relaxed);
                    if online != prev {
                        let _ = health_handle.emit("backend-status", serde_json::json!({ "online": online }));
                    }
                }
            });

            // ── Deep link: register imax:// scheme and forward to frontend ──
            #[cfg(desktop)]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                // Register at runtime (required on Windows/Linux; macOS uses Info.plist)
                #[cfg(any(windows, target_os = "linux"))]
                if let Err(e) = app.deep_link().register_all() {
                    eprintln!("[maxee] Deep link register_all failed: {e}");
                }

                let pending_urls = app.state::<DeepLinkState>().pending_urls.clone();
                let dl_handle = app.handle().clone();
                app.deep_link().on_open_url(move |event| {
                    let urls: Vec<String> = event
                        .urls()
                        .iter()
                        .map(|u| u.to_string())
                        .filter(|u| is_allowed_deep_link(u))
                        .collect();
                    if urls.is_empty() {
                        return;
                    }
                    eprintln!("[maxee] Deep link received: {:?}", urls);
                    if let Ok(mut pending) = pending_urls.lock() {
                        pending.extend(urls.clone());
                    }
                    let _ = window::open_dashboard(dl_handle.clone());
                    if let Some(win) = dl_handle.get_webview_window("dashboard") {
                        let _ = win.show();
                        let _ = win.set_focus();
                        let _ = win.emit("deep-link-received", &urls);
                    }
                });

                // Cold-start callback support: if app was launched by a deep link,
                // capture and emit startup URLs for the frontend to consume.
                if let Ok(Some(start_urls)) = app.deep_link().get_current() {
                    let urls: Vec<String> = start_urls
                        .iter()
                        .map(|u| u.to_string())
                        .filter(|u| is_allowed_deep_link(u))
                        .collect();
                    if !urls.is_empty() {
                        if let Ok(mut pending) = app.state::<DeepLinkState>().pending_urls.lock() {
                            pending.extend(urls.clone());
                        }
                        let _ = window::open_dashboard(app.handle().clone());
                        if let Some(win) = app.get_webview_window("dashboard") {
                            let _ = win.emit("deep-link-received", &urls);
                        }
                    }
                }
            }

            Ok(())
        })
        .manage(AudioState::default())
        .manage(DeepLinkState::default())
        .manage(shortcuts::RegisteredShortcuts::default())
        .manage(capture::CaptureState::default())
        .invoke_handler(tauri::generate_handler![
            greet,
            open_overlay,
            close_overlay,
            set_always_on_top,
            exit_app,
            consume_pending_deep_links,
            // Window commands
            window::set_window_height,
            window::open_dashboard,
            window::toggle_dashboard,
            window::position_window_top_center,
            window::move_window,
            window::toggle_maximize_overlay,
            // Shortcut commands
            shortcuts::update_shortcuts,
            shortcuts::set_app_icon_visibility,
            // Capture commands
            capture::start_screen_capture,
            capture::capture_selected_area,
            capture::close_overlay_window,
            capture::list_monitors,
            capture::capture_monitor_screenshot,
            capture::capture_overlay_monitor,
            // Speaker commands
            speaker::start_system_audio_capture,
            speaker::stop_system_audio_capture,
            speaker::manual_stop_continuous,
            speaker::check_system_audio_access,
            speaker::request_system_audio_access,
            speaker::get_vad_config,
            speaker::update_vad_config,
            speaker::get_capture_status,
            speaker::get_audio_sample_rate,
            speaker::get_output_devices,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
