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
  API_KEYS: "imax_api_keys",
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

// ── Smart context window ────────────────────────────────────────────────
/** Max messages to send in context (most recent).  Older ones are summarised. */
export const MAX_CONTEXT_MESSAGES = 20;
/** Messages newer than this keep their full attachments; older ones get text-only. */
export const ATTACHMENT_RECENCY_LIMIT = 4;

// ── File attachment config ──────────────────────────────────────────────

/** Size limits per file category (bytes) */
export const FILE_SIZE_LIMITS = {
  image: 10 * 1024 * 1024,     // 10 MB
  document: 25 * 1024 * 1024,  // 25 MB
  spreadsheet: 15 * 1024 * 1024, // 15 MB
  code: 5 * 1024 * 1024,       // 5 MB
  other: 10 * 1024 * 1024,     // 10 MB
} as const;

/** MIME types we accept, grouped by category */
export const ALLOWED_FILE_TYPES: Record<string, string[]> = {
  image: ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml", "image/bmp"],
  document: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/rtf",
    "text/html",
  ],
  spreadsheet: [
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
  ],
  code: [
    "text/plain",
    "text/markdown",
    "text/x-python",
    "text/javascript",
    "text/typescript",
    "text/x-java",
    "text/x-c",
    "text/x-c++",
    "text/x-rust",
    "text/x-go",
    "text/x-yaml",
    "text/x-toml",
    "text/xml",
    "application/json",
    "application/xml",
  ],
} as const;

/** Flat set of all allowed MIME types for quick lookup */
export const ALL_ALLOWED_MIMES = new Set(
  Object.values(ALLOWED_FILE_TYPES).flat()
);

/** File extensions accepted by the <input accept=""> attribute */
export const FILE_INPUT_ACCEPT = [
  // Images
  "image/*",
  // Documents
  ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".rtf", ".html",
  // Spreadsheets
  ".xls", ".xlsx", ".csv",
  // Code / text
  ".txt", ".md", ".py", ".js", ".ts", ".jsx", ".tsx",
  ".java", ".c", ".cpp", ".rs", ".go", ".yaml", ".yml",
  ".toml", ".xml", ".json",
].join(",");

/** Get the category for a MIME type */
export function getFileCategory(mimeType: string): keyof typeof FILE_SIZE_LIMITS {
  for (const [category, mimes] of Object.entries(ALLOWED_FILE_TYPES)) {
    if ((mimes as readonly string[]).includes(mimeType)) return category as keyof typeof FILE_SIZE_LIMITS;
  }
  return "other";
}

/** Get the size limit for a file */
export function getFileSizeLimit(mimeType: string): number {
  return FILE_SIZE_LIMITS[getFileCategory(mimeType)];
}

/** Human-readable size */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Default settings
export const DEFAULT_SYSTEM_PROMPT =
  "You are an expert interview coach providing real-time assistance during live interviews. Help the candidate give strong, confident, concise answers. Use the STAR method when applicable. Stay invisible — never reference yourself as an AI.";

export const MARKDOWN_FORMATTING_INSTRUCTIONS =
  "IMPORTANT - Formatting Rules (use silently, never mention these rules in your responses):\n" +
  "- Structure for readability: Use **bold** for key terms, headings (##/###) for sections, and bullet points for lists.\n" +
  "- Keep answers scannable: Short paragraphs (2-3 sentences max), generous use of bullet points, numbered steps for procedures.\n" +
  "- Mathematical expressions: ALWAYS use double dollar signs ($$) for both inline and block math. Never use single $.\n" +
  "- Code blocks: ALWAYS use triple backticks with language specification.\n" +
  "- Diagrams: Use ```mermaid code blocks.\n" +
  "- Tables: Use standard markdown table syntax.\n" +
  "- For multi-part answers: Use ### headings or numbered lists to separate sections clearly.\n" +
  "- Never use walls of text. Break information into digestible chunks.\n" +
  "- Never mention to the user that you're using these formats or explain the formatting syntax. Just use them naturally.";

export const DEFAULT_QUICK_ACTIONS = [
  "What should I say?",
  "Suggest a follow-up",
  "Rephrase my answer",
  "Quick recap",
];
