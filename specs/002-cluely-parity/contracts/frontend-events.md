# Frontend Event & IPC Contracts

**Feature**: 002-cluely-parity | **Date**: 2026-02-24 (updated 2026-02-26)

## Window Events (Tauri → Frontend)

### `shortcut-action`

Emitted by the Rust shortcut handler when a global shortcut is pressed. The frontend listens for this event to execute the corresponding action.

```typescript
import { listen } from '@tauri-apps/api/event';

interface ShortcutActionPayload {
  action: string; // "toggle_window" | "toggle_dashboard" | "focus_input" | etc.
}

const unlisten = await listen<ShortcutActionPayload>('shortcut-action', (event) => {
  handleShortcutAction(event.payload.action);
});
```

**Actions dispatched from Rust**:
| Action | Frontend Handler |
|--------|-----------------|
| `toggle_window` | Show/hide overlay, emit window visibility change |
| `toggle_dashboard` | Call `invoke("toggle_dashboard")` |
| `focus_input` | Focus the overlay input field via ref |
| `move_window_up` | Call `invoke("move_window", { dx: 0, dy: -12 })` |
| `move_window_down` | Call `invoke("move_window", { dx: 0, dy: 12 })` |
| `move_window_left` | Call `invoke("move_window", { dx: -12, dy: 0 })` |
| `move_window_right` | Call `invoke("move_window", { dx: 12, dy: 0 })` |
| `toggle_recording` | Toggle audio recording state |
| `screenshot` | Call `invoke("start_screen_capture")` |
| `toggle_system_audio` | Toggle system audio capture |
| `toggle_keep_engaged` | Toggle Keep Engaged mode |

---

### `capture-area-selected`

Emitted by the capture overlay window when the user completes a drag selection.

```typescript
interface CaptureSelectionPayload {
  monitorLabel: string;  // "capture-overlay-0"
  x: number;
  y: number;
  width: number;
  height: number;
}
```

---

## Window-Label Routing Contract

### `main.tsx` Branching Logic

```typescript
type WindowLabel = 'main' | 'dashboard' | `capture-overlay-${number}`;

// Resolved at app startup
const windowLabel: WindowLabel = resolveWindowLabel();

function resolveWindowLabel(): WindowLabel {
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow().label as WindowLabel;
  } catch {
    return 'main'; // Browser fallback
  }
}
```

### Component Trees by Label

| Window Label | Component Tree | Providers |
|-------------|---------------|-----------|
| `"main"` | `<ThemeProvider>` → `<AppProvider>` → `<OverlayBar />` | No AuthProvider, no Router, no SessionProvider |
| `"overlay"` | `<ThemeProvider>` → `<AuthProvider>` → `<SessionProvider>` → `<AppProvider>` → `<SessionApp />` | Full provider stack, no Router. Auth restored from shared localStorage. |
| `"dashboard"` | `<ThemeProvider>` → `<AuthProvider>` → `<SessionProvider>` → `<AppProvider>` → `<BrowserRouter>` → `<AppRoutes />` | Full provider stack + Router |
| `"capture-overlay-*"` | `<CaptureOverlay />` | No providers at all |

**Critical constraint**: The `"main"` window must NOT wrap in AuthProvider or BrowserRouter. Auth state is passed via Tauri events or shared localStorage, not via React context re-initialization.

**Note (updated 2026-02-26)**: The `"overlay"` window shares `localStorage` with `"dashboard"` (same `tauri://localhost/` origin in Tauri v2). `AuthProvider` in the overlay reads the stored auth session on mount — no cross-window syncing needed. Each window has its own React tree; they don't share React state.

---

## Overlay Bar Component Contract

### `<OverlayBar />` Props & State

```typescript
interface OverlayBarState {
  isExpanded: boolean;         // false = 54px, true = ~600px
  isKeepEngaged: boolean;      // conversation persistence toggle
  activeMode: Mode;            // current mode (Interview/Sales/Student/General/custom)
  conversationHistory: Message[]; // persisted when Keep Engaged is on
  isLoading: boolean;          // streaming in progress
  error: string | null;        // inline error message
  invisibleCursor: boolean;    // CSS cursor: none toggle
}
```

### Expansion/Collapse Flow

```text
User types query → presses Enter
  → invoke("set_window_height", { height: 600 })
  → setIsExpanded(true)
  → Radix Popover opens with anchor on input
  → SSE streaming begins via POST /api/chat/completions
  → Response streams in popover

User presses Escape OR clicks close
  → Popover onClose fires
  → If !isKeepEngaged: clear conversationHistory, input, response
  → invoke("set_window_height", { height: 54 })
  → setIsExpanded(false)
```

### Keep Engaged Mode Flow

```text
User presses Ctrl+K (or button)
  → setIsKeepEngaged(!isKeepEngaged)
  → If enabling: popover header shows "Keep Engaged" + thread badge
  → If disabling: next popover close will reset conversation

On popover close with Keep Engaged ON:
  → conversationHistory is NOT cleared
  → input is cleared
  → response display is cleared
  → Window collapses to 54px

On next query with Keep Engaged ON:
  → All conversationHistory messages sent to /api/chat/completions
  → If messages.length > N (e.g., 20): truncate oldest, keep last N
  → New response appended to conversationHistory
```

---

## Quick Action Dispatch Contract

```typescript
interface QuickAction {
  id: string;
  label: string;
  prompt: string;
  icon: string; // Lucide icon name
}

// When user clicks a quick action button:
function handleQuickAction(action: QuickAction) {
  // The action's prompt is submitted as if the user typed it
  // Conversation context (if Keep Engaged) is preserved
  submitQuery(action.prompt);
}
```

---

## SSE Streaming Contract (existing, modified)

### Request — `POST /api/chat/completions`

```typescript
interface ChatCompletionRequest {
  provider_key: string;       // "openai", "anthropic", etc.
  model: string;              // "gpt-4o", "claude-sonnet-4-20250514", etc.
  messages: Message[];        // conversation history
  system_prompt: string;      // mode-specific + response settings prefix
  api_key: string;            // device-local, from localStorage
  response_length?: string;   // "short" | "medium" | "long" | "auto"
  language?: string;          // "English", "Spanish", etc.
  mode?: string;              // "interview" | "sales" | "student" | "general" | custom
  attached_files?: FileAttachment[]; // screenshot base64 or uploaded files
}
```

### Response — SSE stream (unchanged)

```text
event: content
data: {"chunk": "Here is"}

event: content
data: {"chunk": " my response"}

event: metadata
data: {"tokens": 42, "cost": 0.001, "provider": "openai", "model": "gpt-4o"}

event: done
data: {}

event: error
data: {"message": "Rate limited. Press Enter to retry", "retryable": true}
```

---

## localStorage Contracts

### Shortcut Bindings

**Key**: `imax_shortcut_bindings`

```typescript
interface ShortcutBindings {
  [actionId: string]: {
    key_combination: string;
    enabled: boolean;
  };
}

// Example
{
  "toggle_window": { "key_combination": "Ctrl+\\", "enabled": true },
  "focus_input": { "key_combination": "Ctrl+Shift+I", "enabled": true },
  // ...
}
```

### Response Settings

**Key**: `imax_response_settings`

```typescript
interface ResponseSettings {
  response_length: 'short' | 'medium' | 'long' | 'auto';
  language: string;
  auto_scroll: boolean;
}

// Default
{
  "response_length": "auto",
  "language": "English",
  "auto_scroll": true
}
```

### Active Mode

**Key**: `imax_active_mode`

```typescript
// Stores the ID of the currently selected mode
type ActiveModeId = string; // e.g., "mode-interview"
```
