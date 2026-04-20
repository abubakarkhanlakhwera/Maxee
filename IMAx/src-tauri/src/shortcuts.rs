// Global keyboard shortcut registration and dispatch.
// Implements update_shortcuts, set_app_icon_visibility, and handle_shortcut_action
// per contracts/rust-commands.md.

use std::collections::HashMap;
use std::sync::Mutex;

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::GlobalShortcutExt;

/// Managed state mapping shortcut string → action name for handler dispatch.
pub struct RegisteredShortcuts(pub Mutex<HashMap<String, String>>);

impl Default for RegisteredShortcuts {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

/// Config received from the frontend mapping action names to key combinations.
/// Example: { "toggle_window": "Ctrl+\\", "focus_input": "Ctrl+Shift+I" }
#[derive(Debug, Deserialize)]
pub struct ShortcutsConfig(pub HashMap<String, String>);

/// Dispatches a shortcut press to the frontend via the `shortcut-action` event.
pub fn handle_shortcut_action(app: &AppHandle, shortcut: &tauri_plugin_global_shortcut::Shortcut) {
    let shortcut_str = shortcut.to_string();

    // Look up which action this shortcut is mapped to
    if let Some(state) = app.try_state::<RegisteredShortcuts>() {
        let map = state.0.lock().unwrap();
        if let Some(action) = map.get(&shortcut_str) {
            let _ = app.emit("shortcut-action", serde_json::json!({ "action": action }));
        }
    }
}

/// Unregisters all existing shortcuts and registers new ones from the provided config.
#[tauri::command]
pub fn update_shortcuts(
    app: AppHandle,
    state: tauri::State<'_, RegisteredShortcuts>,
    config: ShortcutsConfig,
) -> Result<(), String> {
    let global_shortcut = app.global_shortcut();

    // Unregister all existing shortcuts
    global_shortcut
        .unregister_all()
        .map_err(|e| format!("Failed to unregister shortcuts: {}", e))?;

    // Clear the registered shortcuts map
    let mut map = state
        .0
        .lock()
        .map_err(|e| format!("Failed to lock shortcuts state: {}", e))?;
    map.clear();

    // Register each new shortcut
    for (action, key_combo) in config.0.iter() {
        let shortcut: tauri_plugin_global_shortcut::Shortcut = key_combo
            .parse()
            .map_err(|e| format!("Failed to parse shortcut '{}': {}", key_combo, e))?;

        global_shortcut
            .register(shortcut)
            .map_err(|e| format!("Failed to register shortcut '{}': {}", key_combo, e))?;

        map.insert(shortcut.to_string(), action.clone());
    }

    Ok(())
}

/// Hides or shows the application from the taskbar/dock.
#[tauri::command]
pub fn set_app_icon_visibility(app: AppHandle, visible: bool) -> Result<(), String> {
    // Windows/Linux: set_skip_taskbar(!visible)
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        let mut applied = false;
        for label in ["dashboard", "overlay", "main"] {
            if let Some(window) = app.get_webview_window(label) {
                window
                    .set_skip_taskbar(!visible)
                    .map_err(|e| format!("Failed to set taskbar visibility on {}: {}", label, e))?;
                applied = true;
            }
        }
        if !applied {
            return Err("No app window found to update taskbar visibility".to_string());
        }
    }

    // macOS: set_activation_policy
    #[cfg(target_os = "macos")]
    {
        use tauri::ActivationPolicy;
        if visible {
            app.set_activation_policy(ActivationPolicy::Regular);
        } else {
            app.set_activation_policy(ActivationPolicy::Accessory);
        }
    }

    // Suppress unused variable warning on non-windows/non-macos
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    {
        let _ = (app, visible);
    }

    Ok(())
}
