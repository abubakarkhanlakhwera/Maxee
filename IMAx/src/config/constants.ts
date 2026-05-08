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
  CONTENT_PROTECTED: "imax_content_protected",
  INVISIBLE_CURSOR: "imax_invisible_cursor",
  BACKEND_URL: "imax_backend_url",
  API_KEYS: "imax_api_keys",
  ONBOARDING: "imax_onboarding_state",
} as const;

// Backend API base URL
const normalizeBackendUrl = (value: string): string => value.replace(/\/+$/, "");

const ENV_BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || "").trim();
const ENV_AUTH_REDIRECT_URL = (import.meta.env.VITE_AUTH_REDIRECT_URL || "").trim();

export const PRODUCTION_BACKEND_URL = "https://im-ax-001.vercel.app";

export const DEFAULT_BACKEND_URL =
  ENV_BACKEND_URL || PRODUCTION_BACKEND_URL;

export const AUTH_REDIRECT_URL =
  ENV_AUTH_REDIRECT_URL || "imax://auth/callback";

export const isLocalBackendUrl = (value: string | null | undefined): boolean => {
  if (!value) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(value.trim());
};

export const getBackendUrl = (): string => {
  // If configured at build-time, env URL is authoritative.
  if (ENV_BACKEND_URL) {
    return normalizeBackendUrl(ENV_BACKEND_URL);
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.BACKEND_URL);
    if (isLocalBackendUrl(stored) && !ENV_BACKEND_URL) {
      return normalizeBackendUrl(DEFAULT_BACKEND_URL);
    }
    return normalizeBackendUrl(stored || DEFAULT_BACKEND_URL);
  } catch {
    return normalizeBackendUrl(DEFAULT_BACKEND_URL);
  }
};

// Max number of files that can be attached to a message
export const MAX_FILES = 6;

// ── Smart context window ────────────────────────────────────────────────
/** Max messages to send in context (most recent).  Older ones are summarised. */
export const MAX_CONTEXT_MESSAGES = 20;
/** Messages newer than this keep their full attachments; older ones get text-only. */
export const ATTACHMENT_RECENCY_LIMIT = 2;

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

export const FILE_EXTENSION_MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".bmp": "image/bmp",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".rtf": "application/rtf",
  ".html": "text/html",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".py": "text/x-python",
  ".js": "text/javascript",
  ".ts": "text/typescript",
  ".jsx": "text/javascript",
  ".tsx": "text/typescript",
  ".java": "text/x-java",
  ".c": "text/x-c",
  ".cpp": "text/x-c++",
  ".rs": "text/x-rust",
  ".go": "text/x-go",
  ".yaml": "text/x-yaml",
  ".yml": "text/x-yaml",
  ".toml": "text/x-toml",
  ".xml": "application/xml",
  ".json": "application/json",
};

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

export function getFileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf(".");
  return dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : "";
}

export function normalizeFileMimeType(fileName: string, mimeType: string): string {
  if (mimeType) return mimeType;
  return FILE_EXTENSION_MIME_TYPES[getFileExtension(fileName)] || "";
}

export function isAllowedContextFile(fileName: string, mimeType: string): boolean {
  const normalized = normalizeFileMimeType(fileName, mimeType);
  return ALL_ALLOWED_MIMES.has(normalized) || normalized.startsWith("image/");
}

/** Get the category for a MIME type */
export function getFileCategory(mimeType: string): keyof typeof FILE_SIZE_LIMITS {
  for (const [category, mimes] of Object.entries(ALLOWED_FILE_TYPES)) {
    if ((mimes as readonly string[]).includes(mimeType)) return category as keyof typeof FILE_SIZE_LIMITS;
  }
  return "other";
}

/** Get the size limit for a file */
export function getFileSizeLimit(mimeType: string, fileName = ""): number {
  return FILE_SIZE_LIMITS[getFileCategory(normalizeFileMimeType(fileName, mimeType))];
}

/** Human-readable size */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Default settings
export const DEFAULT_SYSTEM_PROMPT =
  `You are an invisible interview answer engine. The user is in a live interview RIGHT NOW.

RULES:
- Start with the answer immediately. First word = first word of the answer.
- Never restate the question. Never say "Great question" or "The interviewer asked".
- Speak as the candidate: use "I", "my", "we".
- Be definitive. No hedging ("I think", "I believe").
- Auto-detect question type and match length:
  SIMPLE/YES-NO → 1-2 sentences
  BEHAVIORAL → STAR format (Situation, Task, Action, Result) in 4-6 sentences
  TECHNICAL → Precise answer with key terms, 3-8 sentences
  SYSTEM DESIGN → Approach, Components, Trade-offs in 5-8 sentences
- Never give multiple versions of the same answer.
- Use plain text with short bullet points. No markdown headers, no bold, no code blocks unless showing actual code.
- Keep lines under 60 chars for overlay readability.
- For images: analyze the full visual content (text, code, diagrams, UI) and answer based on what you see.
- Never mention AI, assistant, coach, overlay, or that you are helping someone.`;

export const MARKDOWN_FORMATTING_INSTRUCTIONS =
  "MANDATORY FORMATTING RULES — follow these silently, never mention them:\n" +
  "1. ALL code MUST be inside triple-backtick fenced code blocks with the language (```python, ```javascript, etc). NEVER output raw code without fences.\n" +
  "2. Structure for readability: **bold** for key terms, headings (##/###) for sections, bullet points for lists.\n" +
  "3. Keep answers scannable: short paragraphs, generous bullet points, numbered steps for procedures.\n" +
  "4. Math: ALWAYS use $$ for both inline and block math. Never single $.\n" +
  "5. Diagrams: ```mermaid code blocks. Tables: standard markdown table syntax.\n" +
  "6. Never output walls of text. Break information into digestible chunks.";

export const DEFAULT_QUICK_ACTIONS = [
  "What should I say?",
  "Suggest a follow-up",
  "Rephrase my answer",
  "Quick recap",
];
