// Response settings storage
import { STORAGE_KEYS } from "@/config/constants";
import { safeLocalStorage } from "@/lib";
import { scheduleSyncToBackend } from "./settings-sync";

export interface ResponseSettings {
  responseLength: "short" | "medium" | "long" | "auto";
  language: string;
  autoScroll: boolean;
}

const DEFAULT_RESPONSE_SETTINGS: ResponseSettings = {
  responseLength: "auto",
  language: "english",
  autoScroll: true,
};

export const getResponseSettings = (): ResponseSettings => {
  const stored = safeLocalStorage.getItem(STORAGE_KEYS.RESPONSE_SETTINGS);
  if (!stored) return DEFAULT_RESPONSE_SETTINGS;
  try {
    return { ...DEFAULT_RESPONSE_SETTINGS, ...JSON.parse(stored) };
  } catch {
    return DEFAULT_RESPONSE_SETTINGS;
  }
};

export const setResponseSettings = (settings: Partial<ResponseSettings>): ResponseSettings => {
  const current = getResponseSettings();
  const updated = { ...current, ...settings };
  safeLocalStorage.setItem(STORAGE_KEYS.RESPONSE_SETTINGS, JSON.stringify(updated));
  scheduleSyncToBackend();
  return updated;
};

export const updateResponseLength = (responseLength: string): ResponseSettings => {
  return setResponseSettings({ responseLength: responseLength as ResponseSettings["responseLength"] });
};

export const updateLanguage = (language: string): ResponseSettings => {
  return setResponseSettings({ language });
};

export const updateAutoScroll = (autoScroll: boolean): ResponseSettings => {
  return setResponseSettings({ autoScroll });
};
