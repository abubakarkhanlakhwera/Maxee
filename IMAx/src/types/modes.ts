// Types for window labels, mode entities, and related contracts.
// See contracts/frontend-events.md and data-model.md.

/** Window labels used for Tauri window-label routing. */
export type WindowLabel = "main" | "dashboard" | "overlay" | `capture-overlay-${number}`;

/** A mode configuration combining a system prompt, quick actions, and UI labels. */
export interface Mode {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  system_prompt_id: string | null;
  quick_actions: QuickAction[];
  is_built_in: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** A quick action button within a mode. */
export interface QuickAction {
  id: string;
  label: string;
  prompt: string;
  icon: string; // Lucide icon name
}

/** Shortcut binding stored in localStorage. */
export interface ShortcutBinding {
  key_combination: string;
  enabled: boolean;
}

/** Map of action IDs to shortcut bindings. */
export interface ShortcutBindings {
  [actionId: string]: ShortcutBinding;
}

/** Response settings stored in localStorage. */
export interface ResponseSettings {
  response_length: "short" | "medium" | "long" | "auto";
  language: string;
  auto_scroll: boolean;
}

/** Payload emitted by the Rust shortcut handler. */
export interface ShortcutActionPayload {
  action: string;
}

/** Monitor info returned by list_monitors / start_screen_capture. */
export interface MonitorInfo {
  label: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  is_primary: boolean;
}

/** Payload for capture area selection. */
export interface CaptureSelectionPayload {
  monitorLabel: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
