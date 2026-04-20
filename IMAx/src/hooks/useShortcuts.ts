// useShortcuts — Global keyboard shortcuts hook.
// Loads shortcut bindings from localStorage, provides platform-specific defaults,
// sends config to Rust via invoke("update_shortcuts") on mount and when bindings change.

import { useState, useCallback, useEffect, useMemo } from "react";
import { safeLocalStorage } from "@/lib";
import type { ShortcutBinding } from "@/types/shortcuts";

const STORAGE_KEY = "imax_shortcut_bindings";

/** Get the current platform */
function getPlatform(): "macos" | "windows" | "linux" {
  const userAgent = navigator.userAgent.toLowerCase();
  if (userAgent.includes("mac")) return "macos";
  if (userAgent.includes("linux")) return "linux";
  return "windows";
}

/** Default shortcut bindings per platform */
function getDefaultBindings(): Record<string, ShortcutBinding> {
  const platform = getPlatform();
  const ctrl = platform === "macos" ? "Super" : "Control";

  return {
    toggle_window: {
      action: "toggle_window",
      key: `${ctrl}+\\`,
      enabled: true,
    },
    focus_input: {
      action: "focus_input",
      key: `${ctrl}+Shift+I`,
      enabled: true,
    },
    toggle_keep_engaged: {
      action: "toggle_keep_engaged",
      key: `${ctrl}+K`,
      enabled: true,
    },
    toggle_recording: {
      action: "toggle_recording",
      key: `${ctrl}+Shift+R`,
      enabled: true,
    },
    screenshot: {
      action: "screenshot",
      key: `${ctrl}+Shift+S`,
      enabled: true,
    },
    screenshot_capture: {
      action: "screenshot_capture",
      key: `${ctrl}+Shift+X`,
      enabled: true,
    },
    toggle_system_audio: {
      action: "toggle_system_audio",
      key: `${ctrl}+Shift+A`,
      enabled: true,
    },
    move_window_up: {
      action: "move_window_up",
      key: `${ctrl}+Up`,
      enabled: true,
    },
    move_window_down: {
      action: "move_window_down",
      key: `${ctrl}+Down`,
      enabled: true,
    },
    move_window_left: {
      action: "move_window_left",
      key: `${ctrl}+Left`,
      enabled: true,
    },
    move_window_right: {
      action: "move_window_right",
      key: `${ctrl}+Right`,
      enabled: true,
    },
    increase_opacity: {
      action: "increase_opacity",
      key: `${ctrl}+Shift+=`,
      enabled: true,
    },
    decrease_opacity: {
      action: "decrease_opacity",
      key: `${ctrl}+Shift+-`,
      enabled: true,
    },
    toggle_maximize: {
      action: "toggle_maximize",
      key: `${ctrl}+Shift+M`,
      enabled: true,
    },
    scroll_chat_up: {
      action: "scroll_chat_up",
      key: "Alt+Up",
      enabled: true,
    },
    scroll_chat_down: {
      action: "scroll_chat_down",
      key: "Alt+Down",
      enabled: true,
    },
  };
}

/** Labels for display in settings UI */
export const SHORTCUT_ACTION_LABELS: Record<string, { name: string; description: string }> = {
  toggle_window: { name: "Toggle Window", description: "Show or hide all maxee windows" },
  focus_input: { name: "Focus Input", description: "Focus the overlay input field" },
  toggle_keep_engaged: { name: "Toggle Keep Engaged", description: "Toggle multi-turn conversation mode" },
  toggle_recording: { name: "Toggle Recording", description: "Start or stop audio recording" },
  screenshot: { name: "Screenshot", description: "Capture the screen where the session window is and attach to chat" },
  screenshot_capture: { name: "Quick Screenshot", description: "Single press: capture & attach. Double press (XX): capture, attach & send to AI" },
  toggle_system_audio: { name: "Toggle System Audio", description: "Start or stop system audio capture" },
  move_window_up: { name: "Move Window Up", description: "Move overlay window up" },
  move_window_down: { name: "Move Window Down", description: "Move overlay window down" },
  move_window_left: { name: "Move Window Left", description: "Move overlay window left" },
  move_window_right: { name: "Move Window Right", description: "Move overlay window right" },
  increase_opacity: { name: "Increase Opacity", description: "Make session window more opaque" },
  decrease_opacity: { name: "Decrease Opacity", description: "Make session window more transparent" },
  toggle_maximize: { name: "Toggle Maximize", description: "Maximize or restore the session window" },
  scroll_chat_up: { name: "Scroll Chat Up", description: "Scroll the session chat up (Alt+Up)" },
  scroll_chat_down: { name: "Scroll Chat Down", description: "Scroll the session chat down (Alt+Down)" },
};

export function useShortcuts() {
  const [bindings, setBindings] = useState<Record<string, ShortcutBinding>>(() => {
    try {
      const saved = safeLocalStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge with defaults to catch new shortcuts
        return { ...getDefaultBindings(), ...parsed };
      }
    } catch {
      // Corrupted data
    }
    return getDefaultBindings();
  });

  const platform = useMemo(() => getPlatform(), []);

  // Persist to localStorage and send to Rust on change
  const syncToRust = useCallback(async (config: Record<string, ShortcutBinding>) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      // Build the config map: action_name → shortcut_key_string
      // Rust expects { "toggle_window": "Control+\\", ... }
      const rustConfig: Record<string, string> = {};
      for (const [, binding] of Object.entries(config)) {
        if (binding.enabled) {
          rustConfig[binding.action] = binding.key;
        }
      }
      await invoke("update_shortcuts", { config: rustConfig });
    } catch (e) {
      console.warn("Failed to sync shortcuts to Rust:", e);
    }
  }, []);

  // Send config on mount
  useEffect(() => {
    syncToRust(bindings);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update a single binding
  const updateBinding = useCallback(
    (actionId: string, updates: Partial<ShortcutBinding>) => {
      setBindings((prev) => {
        const next = {
          ...prev,
          [actionId]: { ...prev[actionId], ...updates },
        };
        safeLocalStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        syncToRust(next);
        return next;
      });
    },
    [syncToRust]
  );

  // Reset all to defaults
  const resetToDefaults = useCallback(() => {
    const defaults = getDefaultBindings();
    setBindings(defaults);
    safeLocalStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
    syncToRust(defaults);
  }, [syncToRust]);

  // Detect conflicts
  const conflicts = useMemo(() => {
    const keyMap: Record<string, string[]> = {};
    for (const [, binding] of Object.entries(bindings)) {
      if (!binding.enabled) continue;
      if (!keyMap[binding.key]) keyMap[binding.key] = [];
      keyMap[binding.key].push(binding.action);
    }
    const result: Record<string, string[]> = {};
    for (const [key, actions] of Object.entries(keyMap)) {
      if (actions.length > 1) {
        result[key] = actions;
      }
    }
    return result;
  }, [bindings]);

  return {
    bindings,
    platform,
    updateBinding,
    resetToDefaults,
    conflicts,
  };
}
