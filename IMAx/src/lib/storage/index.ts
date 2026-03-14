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
}

export const DEFAULT_CUSTOMIZABLE_STATE: CustomizableState = {
  appIcon: { isVisible: true },
  alwaysOnTop: { isEnabled: true },
  autostart: { isEnabled: false },
  cursor: { type: "default" },
};

export const getCustomizableState = (): CustomizableState => {
  const stored = safeLocalStorage.getItem(STORAGE_KEYS.CUSTOMIZABLE);
  if (!stored) return DEFAULT_CUSTOMIZABLE_STATE;
  try {
    return { ...DEFAULT_CUSTOMIZABLE_STATE, ...JSON.parse(stored) };
  } catch {
    return DEFAULT_CUSTOMIZABLE_STATE;
  }
};

export const setCustomizableState = (state: CustomizableState): void => {
  safeLocalStorage.setItem(STORAGE_KEYS.CUSTOMIZABLE, JSON.stringify(state));
  scheduleSyncToBackend();
};

export const updateAppIconVisibility = (isVisible: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.appIcon.isVisible = isVisible;
  setCustomizableState(state);
  return state;
};

export const updateAlwaysOnTop = (isEnabled: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.alwaysOnTop.isEnabled = isEnabled;
  setCustomizableState(state);
  return state;
};

export const updateAutostart = (isEnabled: boolean): CustomizableState => {
  const state = getCustomizableState();
  state.autostart.isEnabled = isEnabled;
  setCustomizableState(state);
  return state;
};

export const updateCursorType = (type: CursorType): CustomizableState => {
  const state = getCustomizableState();
  state.cursor.type = type;
  setCustomizableState(state);
  return state;
};
