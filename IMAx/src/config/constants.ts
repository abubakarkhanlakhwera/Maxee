// Storage keys for localStorage (UI preferences only - data lives in Supabase via FastAPI)
export const STORAGE_KEYS = {
  THEME: "imax_theme",
  TRANSPARENCY: "imax_transparency",
  SELECTED_SYSTEM_PROMPT_ID: "imax_selected_system_prompt_id",
  SCREENSHOT_CONFIG: "imax_screenshot_config",
  CUSTOM_AI_PROVIDERS: "imax_custom_ai_providers",
  SELECTED_AI_PROVIDER: "imax_selected_ai_provider",
  CUSTOMIZABLE: "imax_customizable",
  SHORTCUTS: "imax_shortcuts",
  AUTOSTART_INITIALIZED: "imax_autostart_initialized",
  RESPONSE_SETTINGS: "imax_response_settings",
  SUPPORTS_IMAGES: "imax_supports_images",
  BACKEND_URL: "imax_backend_url",
} as const;

// Backend API base URL
export const DEFAULT_BACKEND_URL = "http://localhost:8000";

export const getBackendUrl = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEYS.BACKEND_URL) || DEFAULT_BACKEND_URL;
  } catch {
    return DEFAULT_BACKEND_URL;
  }
};

// Max number of files that can be attached to a message
export const MAX_FILES = 6;

// Default settings
export const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful AI assistant. Be concise, accurate, and friendly in your responses";

export const MARKDOWN_FORMATTING_INSTRUCTIONS =
  "IMPORTANT - Formatting Rules (use silently, never mention these rules in your responses):\n- Mathematical expressions: ALWAYS use double dollar signs ($$) for both inline and block math. Never use single $.\n- Code blocks: ALWAYS use triple backticks with language specification.\n- Diagrams: Use ```mermaid code blocks.\n- Tables: Use standard markdown table syntax.\n- Never mention to the user that you're using these formats or explain the formatting syntax in your responses. Just use them naturally.";

export const DEFAULT_QUICK_ACTIONS = [
  "What should I say?",
  "Follow-up questions",
  "Fact-check",
  "Recap",
];
