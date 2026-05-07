// Customizable state storage
import { STORAGE_KEYS } from "@/config/constants";
import { safeLocalStorage } from "@/lib";
import { scheduleSyncToBackend } from "./settings-sync";

export * from "./ai-providers";
export * from "./shortcuts.storage";
export * from "./response-settings.storage";
export * from "./settings-sync";

export type CursorType = "default" | "invisible" | "auto";

export interface CustomizableState {
  appIcon: { isVisible: boolean };
  alwaysOnTop: { isEnabled: boolean };
  autostart: { isEnabled: boolean };
  cursor: { type: CursorType };
  stealth: {
    contentProtected: boolean;
    invisibleCursor: boolean;
  };
}

export const DEFAULT_CUSTOMIZABLE_STATE: CustomizableState = {
  appIcon: { isVisible: true },
  alwaysOnTop: { isEnabled: true },
  autostart: { isEnabled: false },
  cursor: { type: "default" },
  stealth: {
    contentProtected: true,
    invisibleCursor: false,
  },
};

const readBooleanSetting = (
  key: string,
  fallback: boolean
): boolean => {
  const stored = safeLocalStorage.getItem(key);
  if (stored === null) return fallback;
  return stored === "true";
};

const normalizeCustomizableState = (
  value: Partial<CustomizableState> | null | undefined
): CustomizableState => {
  const state = value || {};

  return {
    appIcon: {
      ...DEFAULT_CUSTOMIZABLE_STATE.appIcon,
      ...(state.appIcon || {}),
    },
    alwaysOnTop: {
      ...DEFAULT_CUSTOMIZABLE_STATE.alwaysOnTop,
      ...(state.alwaysOnTop || {}),
    },
    autostart: {
      ...DEFAULT_CUSTOMIZABLE_STATE.autostart,
      ...(state.autostart || {}),
    },
    cursor: {
      ...DEFAULT_CUSTOMIZABLE_STATE.cursor,
      ...(state.cursor || {}),
    },
    stealth: {
      ...DEFAULT_CUSTOMIZABLE_STATE.stealth,
      ...(state.stealth || {}),
      contentProtected: readBooleanSetting(
        STORAGE_KEYS.CONTENT_PROTECTED,
        state.stealth?.contentProtected ??
          DEFAULT_CUSTOMIZABLE_STATE.stealth.contentProtected
      ),
      invisibleCursor: readBooleanSetting(
        STORAGE_KEYS.INVISIBLE_CURSOR,
        state.stealth?.invisibleCursor ??
          DEFAULT_CUSTOMIZABLE_STATE.stealth.invisibleCursor
      ),
    },
  };
};

export const getCustomizableState = (): CustomizableState => {
  const stored = safeLocalStorage.getItem(STORAGE_KEYS.CUSTOMIZABLE);
  if (!stored) return normalizeCustomizableState(DEFAULT_CUSTOMIZABLE_STATE);
  try {
    return normalizeCustomizableState(JSON.parse(stored));
  } catch {
    return normalizeCustomizableState(DEFAULT_CUSTOMIZABLE_STATE);
  }
};

export const setCustomizableState = (state: CustomizableState): void => {
  const normalized = normalizeCustomizableState(state);
  safeLocalStorage.setItem(STORAGE_KEYS.CUSTOMIZABLE, JSON.stringify(normalized));
  safeLocalStorage.setItem(
    STORAGE_KEYS.CONTENT_PROTECTED,
    String(normalized.stealth.contentProtected)
  );
  safeLocalStorage.setItem(
    STORAGE_KEYS.INVISIBLE_CURSOR,
    String(normalized.stealth.invisibleCursor)
  );
  scheduleSyncToBackend();
};

export const updateAppIconVisibility = (isVisible: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.appIcon = { isVisible };
  setCustomizableState(state);
  return state;
};

export const updateAlwaysOnTop = (isEnabled: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.alwaysOnTop = { isEnabled };
  setCustomizableState(state);
  return state;
};

export const updateAutostart = (isEnabled: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.autostart = { isEnabled };
  setCustomizableState(state);
  return state;
};

export const updateCursorType = (type: CursorType): CustomizableState => {
  const state = getCustomizableState();
  state.cursor = { type };
  setCustomizableState(state);
  return state;
};

export const updateContentProtected = (
  contentProtected: boolean
): CustomizableState => {
  const state = getCustomizableState();
  state.stealth = {
    ...state.stealth,
    contentProtected,
  };
  setCustomizableState(state);
  return state;
};

export const updateInvisibleCursor = (
  invisibleCursor: boolean
): CustomizableState => {
  const state = getCustomizableState();
  state.stealth = {
    ...state.stealth,
    invisibleCursor,
  };
  setCustomizableState(state);
  return state;
};
