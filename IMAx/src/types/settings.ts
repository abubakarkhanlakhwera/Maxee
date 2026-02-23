export type ScreenshotMode = "auto" | "manual";

export interface ScreenshotConfig {
  mode: ScreenshotMode;
  autoPrompt: string;
  enabled: boolean;
}

export interface AppSettings {
  theme: "light" | "dark";
  autostart: boolean;
  alwaysOnTop: boolean;
  appIconVisible: boolean;
  responseLength: "short" | "medium" | "auto";
  language: string;
  autoScroll: boolean;
}

export interface ResponseSettings {
  responseLength: "short" | "medium" | "auto";
  language: string;
  autoScroll: boolean;
}

export interface SettingsState {
  selectedProvider: string;
  apiKey: string;
  isApiKeySubmitted: boolean;
  selectedModel: string;
  customModel: string;
  systemPrompt: string;
  availableModels: string[];
  isLoadingModels: boolean;
  modelsFetchError: string | null;
  screenshotConfig: ScreenshotConfig;
}
