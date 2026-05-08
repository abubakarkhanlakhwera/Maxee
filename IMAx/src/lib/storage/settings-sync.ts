/**
 * Settings Sync — bridges localStorage ↔ backend (SQLite → Supabase)
 *
 * Collects all user-facing settings from localStorage, maps them to the
 * backend `user_settings` columns (+ extra_settings JSON blob), and
 * PATCHes `/api/settings`.  On startup, fetches from backend and seeds
 * localStorage so a fresh device picks up the synced values.
 */

import {
  DEFAULT_BACKEND_URL,
  STORAGE_KEYS,
  isLocalBackendUrl,
} from "@/config/constants";
import { api, fetchSettings, updateSettings } from "@/lib/api";

// ── Debounce timer ──────────────────────────────────────────────────────
let _syncTimer: ReturnType<typeof setTimeout> | null = null;
const DEBOUNCE_MS = 1_500; // coalesce rapid changes

// Prevent re-entrance while a push is in flight
let _pushing = false;

// Preserve backend-managed extra_settings keys we do not explicitly map locally.
let _lastBackendExtraSettings: Record<string, unknown> = {};

/**
 * Collect ALL localStorage settings and PATCH them to the backend.
 * Debounced — safe to call on every tiny change.
 */
export function scheduleSyncToBackend(): void {
  if (_syncTimer) clearTimeout(_syncTimer);
  _syncTimer = setTimeout(() => {
    _syncTimer = null;
    pushSettingsToBackend().catch((err) =>
      console.warn("[settings-sync] push failed:", err)
    );
  }, DEBOUNCE_MS);
}

/**
 * Immediately push all localStorage settings to the backend.
 */
export async function pushSettingsToBackend(): Promise<void> {
  if (_pushing) return;
  if (!api.hasAuthSession()) return; // No auth token — skip silently
  _pushing = true;
  try {
    const payload = collectSettingsPayload();
    if (Object.keys(payload).length === 0) return;
    await updateSettings(payload);
  } finally {
    _pushing = false;
  }
}

/**
 * Build the PATCH body from current localStorage values.
 * Maps localStorage keys → backend column names.
 */
function collectSettingsPayload(): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  // ── Direct-column mappings ──────────────────────────────────────────
  // The desktop shell is launch-locked to light. Overlay windows force their own
  // dark/transparent theme and do not sync that value.
  out.theme = "light";

  // Transparency (0-100) → overlay_opacity (0-1)
  const transparency = safeGet(STORAGE_KEYS.TRANSPARENCY);
  if (transparency !== null) {
    out.overlay_opacity = Math.round(((100 - Number(transparency)) / 100) * 100) / 100;
  }

  // Response settings (language, response_length, auto_scroll)
  const respRaw = safeGet(STORAGE_KEYS.RESPONSE_SETTINGS);
  if (respRaw) {
    try {
      const resp = JSON.parse(respRaw);
      if (resp.language) out.language = resp.language;
      if (resp.responseLength) out.response_length = resp.responseLength;
      if (typeof resp.autoScroll === "boolean") out.auto_scroll = resp.autoScroll;
    } catch { /* ignore */ }
  }

  // Selected AI provider
  const aiRaw = safeGet(STORAGE_KEYS.SELECTED_AI_PROVIDER);
  if (aiRaw) {
    try {
      const ai = JSON.parse(aiRaw);
      if (ai.provider) out.selected_provider_key = ai.provider;
      // Model may be in variables under common key names
      const model = ai.variables?.model || ai.variables?.MODEL;
      if (model) out.selected_model = model;
    } catch { /* ignore */ }
  }

  // Selected system prompt
  const promptId = safeGet(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID);
  if (promptId) out.selected_system_prompt_id = promptId;

  // Backend URL
  const backendUrl = safeGet(STORAGE_KEYS.BACKEND_URL);
  if (backendUrl && !isLocalBackendUrl(backendUrl)) out.backend_url = backendUrl;

  // Customizable state → individual columns
  const custRaw = safeGet(STORAGE_KEYS.CUSTOMIZABLE);
  if (custRaw) {
    try {
      const cust = JSON.parse(custRaw);
      if (cust.appIcon && typeof cust.appIcon.isVisible === "boolean")
        out.app_icon_visible = cust.appIcon.isVisible;
      if (cust.alwaysOnTop && typeof cust.alwaysOnTop.isEnabled === "boolean")
        out.always_on_top = cust.alwaysOnTop.isEnabled;
      if (cust.autostart && typeof cust.autostart.isEnabled === "boolean")
        out.autostart = cust.autostart.isEnabled;
    } catch { /* ignore */ }
  }

  // ── Extra settings (JSON blob for fields without dedicated columns) ──
  const extra: Record<string, unknown> = { ..._lastBackendExtraSettings };

  const screenshotRaw = safeGet(STORAGE_KEYS.SCREENSHOT_CONFIG);
  if (screenshotRaw) {
    try { extra.screenshot_config = JSON.parse(screenshotRaw); } catch { /* ignore */ }
  }

  const shortcutsRaw = safeGet(STORAGE_KEYS.SHORTCUTS);
  if (shortcutsRaw) {
    try { extra.shortcuts = JSON.parse(shortcutsRaw); } catch { /* ignore */ }
  }

  const customProvidersRaw = safeGet(STORAGE_KEYS.CUSTOM_AI_PROVIDERS);
  if (customProvidersRaw) {
    try {
      // Strip sensitive fields (curl may embed API keys) — only sync metadata
      const providers = JSON.parse(customProvidersRaw);
      extra.custom_ai_providers = Array.isArray(providers)
        ? providers.map((p: any) => ({ id: p.id, name: p.name, isCustom: p.isCustom }))
        : providers;
    } catch { /* ignore */ }
  }

  const supportsImages = safeGet(STORAGE_KEYS.SUPPORTS_IMAGES);
  if (supportsImages !== null) extra.supports_images = supportsImages === "true";

  // STT provider selection (provider name only — no API keys)
  const sttRaw = safeGet("imax_selected_stt_provider");
  if (sttRaw) {
    try {
      const stt = JSON.parse(sttRaw);
      extra.selected_stt_provider = { provider: stt.provider };
    } catch { /* ignore */ }
  }

  // NOTE: ai_provider_variables intentionally excluded — contains API keys.
  // API keys are managed via the encrypted api_key_pool, not extra_settings.

  // Cursor type from customizable
  if (custRaw) {
    try {
      const cust = JSON.parse(custRaw);
      if (cust.cursor?.type) extra.cursor_type = cust.cursor.type;
      if (cust.stealth && typeof cust.stealth.contentProtected === "boolean") {
        extra.content_protected = cust.stealth.contentProtected;
      }
      if (cust.stealth && typeof cust.stealth.invisibleCursor === "boolean") {
        extra.invisible_cursor = cust.stealth.invisibleCursor;
      }
    } catch { /* ignore */ }
  }

  const contentProtected = safeGet(STORAGE_KEYS.CONTENT_PROTECTED);
  if (contentProtected !== null) extra.content_protected = contentProtected === "true";

  const invisibleCursor = safeGet(STORAGE_KEYS.INVISIBLE_CURSOR);
  if (invisibleCursor !== null) extra.invisible_cursor = invisibleCursor === "true";

  const onboardingRaw = safeGet(STORAGE_KEYS.ONBOARDING);
  if (onboardingRaw) {
    try {
      const onboarding = JSON.parse(onboardingRaw);
      if (onboarding && typeof onboarding === "object") {
        extra.onboarding = onboarding;
      }
    } catch { /* ignore */ }
  }

  if (Object.keys(extra).length > 0) {
    out.extra_settings = extra;
  }

  return out;
}

/**
 * Fetch settings from backend and apply to localStorage.
 * Backend values take precedence (they may come from another device via Supabase).
 * Called once on app startup after authentication.
 */
export async function loadSettingsFromBackend(): Promise<void> {
  if (!api.hasAuthSession()) return; // No auth token — skip silently
  try {
    const settings = await fetchSettings();
    if (!settings || typeof settings !== "object") return;

    // ── Direct-column → localStorage ──────────────────────────────────
    safeSet(STORAGE_KEYS.THEME, "light");

    // overlay_opacity (0-1) → transparency (0-100)
    if (typeof settings.overlay_opacity === "number") {
      const transparency = Math.round((1 - settings.overlay_opacity) * 100);
      safeSet(STORAGE_KEYS.TRANSPARENCY, String(transparency));
    }

    // Response settings
    const currentResp = safeGetJSON(STORAGE_KEYS.RESPONSE_SETTINGS, {});
    const respUpdate: Record<string, unknown> = { ...currentResp };
    if (settings.language) respUpdate.language = settings.language;
    if (settings.response_length) respUpdate.responseLength = settings.response_length;
    if (typeof settings.auto_scroll === "number" || typeof settings.auto_scroll === "boolean") {
      respUpdate.autoScroll = Boolean(settings.auto_scroll);
    }
    safeSet(STORAGE_KEYS.RESPONSE_SETTINGS, JSON.stringify(respUpdate));

    // Selected AI provider (provider key + model only — API keys stay local)
    if (settings.selected_provider_key) {
      const currentAi = safeGetJSON(STORAGE_KEYS.SELECTED_AI_PROVIDER, { provider: "", variables: {} });
      currentAi.provider = settings.selected_provider_key;
      // Merge model from backend into existing local variables (preserves API keys in localStorage)
      if (settings.selected_model && currentAi.variables) {
        currentAi.variables.model = settings.selected_model;
      }
      safeSet(STORAGE_KEYS.SELECTED_AI_PROVIDER, JSON.stringify(currentAi));
    }

    // System prompt ID
    if (settings.selected_system_prompt_id) {
      safeSet(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID, settings.selected_system_prompt_id);
    }

    // Backend URL
    if (settings.backend_url && !isLocalBackendUrl(String(settings.backend_url))) {
      safeSet(STORAGE_KEYS.BACKEND_URL, String(settings.backend_url));
    } else {
      safeSet(STORAGE_KEYS.BACKEND_URL, DEFAULT_BACKEND_URL);
    }

    // Customizable state
    const currentCust = safeGetJSON(STORAGE_KEYS.CUSTOMIZABLE, {
      appIcon: { isVisible: true },
      alwaysOnTop: { isEnabled: true },
      autostart: { isEnabled: false },
      cursor: { type: "default" },
      stealth: { contentProtected: true, invisibleCursor: false },
    });
    if (typeof settings.app_icon_visible === "number" || typeof settings.app_icon_visible === "boolean") {
      currentCust.appIcon = { isVisible: Boolean(settings.app_icon_visible) };
    }
    if (typeof settings.always_on_top === "number" || typeof settings.always_on_top === "boolean") {
      currentCust.alwaysOnTop = { isEnabled: Boolean(settings.always_on_top) };
    }
    if (typeof settings.autostart === "number" || typeof settings.autostart === "boolean") {
      currentCust.autostart = { isEnabled: Boolean(settings.autostart) };
    }

    // ── Extra settings → localStorage ─────────────────────────────────
    const extra = parseExtra(settings.extra_settings);
    _lastBackendExtraSettings = { ...extra };

    if (extra.screenshot_config) {
      safeSet(STORAGE_KEYS.SCREENSHOT_CONFIG, JSON.stringify(extra.screenshot_config));
    }
    if (extra.shortcuts) {
      safeSet(STORAGE_KEYS.SHORTCUTS, JSON.stringify(extra.shortcuts));
    }
    if (extra.custom_ai_providers) {
      safeSet(STORAGE_KEYS.CUSTOM_AI_PROVIDERS, JSON.stringify(extra.custom_ai_providers));
    }
    if (typeof extra.supports_images === "boolean") {
      safeSet(STORAGE_KEYS.SUPPORTS_IMAGES, String(extra.supports_images));
    }
    if (extra.selected_stt_provider) {
      safeSet("imax_selected_stt_provider", JSON.stringify(extra.selected_stt_provider));
    }
    if (extra.cursor_type) {
      currentCust.cursor = { type: extra.cursor_type as string };
    }
    if (typeof extra.content_protected === "boolean") {
      currentCust.stealth = {
        ...currentCust.stealth,
        contentProtected: extra.content_protected,
      };
      safeSet(STORAGE_KEYS.CONTENT_PROTECTED, String(extra.content_protected));
    }
    if (typeof extra.invisible_cursor === "boolean") {
      currentCust.stealth = {
        ...currentCust.stealth,
        invisibleCursor: extra.invisible_cursor,
      };
      safeSet(STORAGE_KEYS.INVISIBLE_CURSOR, String(extra.invisible_cursor));
    }

    if (extra.onboarding && typeof extra.onboarding === "object") {
      safeSet(STORAGE_KEYS.ONBOARDING, JSON.stringify(extra.onboarding));
    }

    safeSet(STORAGE_KEYS.CUSTOMIZABLE, JSON.stringify(currentCust));
  } catch (err) {
    console.warn("[settings-sync] loadSettingsFromBackend failed:", err);
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch { /* ignore */ }
}

function safeGetJSON(key: string, fallback: any): any {
  const raw = safeGet(key);
  if (!raw) return { ...fallback };
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return { ...fallback };
  }
}

function parseExtra(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return {};
}
