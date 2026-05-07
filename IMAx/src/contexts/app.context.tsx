import {
  AI_PROVIDERS,
  DEFAULT_SYSTEM_PROMPT,
  SPEECH_TO_TEXT_PROVIDERS,
  STORAGE_KEYS,
} from "@/config";
import { safeLocalStorage } from "@/lib";
import { checkHealth } from "@/lib/api";
import {
  scheduleSyncToBackend,
  loadSettingsFromBackend,
} from "@/lib/storage/settings-sync";
import {
  getCustomizableState,
  updateAppIconVisibility,
  updateAlwaysOnTop,
  updateAutostart,
  CustomizableState,
  DEFAULT_CUSTOMIZABLE_STATE,
  CursorType,
  updateCursorType,
  updateContentProtected,
  updateInvisibleCursor,
} from "@/lib/storage";
import { IContextType, ScreenshotConfig, TYPE_PROVIDER } from "@/types";
import {
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

const validateAndProcessCurlProviders = (
  providersJson: string,
  providerType: "AI" | "STT"
): TYPE_PROVIDER[] => {
  try {
    const parsed = JSON.parse(providersJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p: any) => p.curl)
      .map((p: any) => {
        const provider = { ...p, isCustom: true };
        if (providerType === "STT" && provider.curl) {
          provider.curl = provider.curl.replace(/AUDIO_BASE64/g, "AUDIO");
        }
        return provider;
      });
  } catch {
    return [];
  }
};

const AppContext = createContext<IContextType | undefined>(undefined);

const applyRuntimeCustomizableState = async (
  state: CustomizableState
): Promise<void> => {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await Promise.allSettled([
      invoke("set_app_icon_visibility", { visible: state.appIcon.isVisible }),
      invoke("set_always_on_top", { enabled: state.alwaysOnTop.isEnabled }),
    ]);
  } catch {
    // Not in Tauri context.
  }

  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setContentProtected(state.stealth.contentProtected);
  } catch {
    // Not in Tauri context.
  }

  try {
    const { enable, disable, isEnabled } = await import(
      "@tauri-apps/plugin-autostart"
    );
    const currentlyEnabled = await isEnabled();
    if (state.autostart.isEnabled && !currentlyEnabled) {
      await enable();
    } else if (!state.autostart.isEnabled && currentlyEnabled) {
      await disable();
    }
  } catch {
    // Plugin unavailable in browser/dev contexts.
  }
};

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [systemPrompt, setSystemPrompt] = useState<string>(
    safeLocalStorage.getItem(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID)
      ? ""
      : DEFAULT_SYSTEM_PROMPT
  );
  const [backendConnected, setBackendConnected] = useState(false);

  // AI Providers
  const [customAiProviders, setCustomAiProviders] = useState<TYPE_PROVIDER[]>([]);
  const [selectedAIProvider, setSelectedAIProvider] = useState<{
    provider: string;
    variables: Record<string, string>;
  }>({ provider: "", variables: {} });

  // STT Providers
  const [customSttProviders, _setCustomSttProviders] = useState<TYPE_PROVIDER[]>([]);
  const [selectedSttProvider, setSelectedSttProvider] = useState<{
    provider: string;
    variables: Record<string, string>;
  }>({ provider: "", variables: {} });

  const [screenshotConfiguration, setScreenshotConfiguration] =
    useState<ScreenshotConfig>({
      mode: "manual",
      autoPrompt: "Analyze this screenshot and provide insights",
      enabled: true,
    });

  const [customizable, setCustomizable] = useState<CustomizableState>(
    DEFAULT_CUSTOMIZABLE_STATE
  );

  const [supportsImages, setSupportsImagesState] = useState<boolean>(() => {
    const stored = safeLocalStorage.getItem(STORAGE_KEYS.SUPPORTS_IMAGES);
    return stored === null ? true : stored === "true";
  });

  const setSupportsImages = (value: boolean) => {
    setSupportsImagesState(value);
    safeLocalStorage.setItem(STORAGE_KEYS.SUPPORTS_IMAGES, String(value));
    scheduleSyncToBackend();
  };

  const loadData = (options: { applyRuntime?: boolean } = {}) => {
    // Load screenshot configuration
    const savedScreenshotConfig = safeLocalStorage.getItem(
      STORAGE_KEYS.SCREENSHOT_CONFIG
    );
    if (savedScreenshotConfig) {
      try {
        const parsed = JSON.parse(savedScreenshotConfig);
        if (typeof parsed === "object" && parsed !== null) {
          setScreenshotConfiguration({
            mode: parsed.mode || "manual",
            autoPrompt: parsed.autoPrompt || "Analyze this screenshot and provide insights",
            enabled: parsed.enabled !== undefined ? parsed.enabled : false,
          });
        }
      } catch {
        // ignore
      }
    }

    // Load custom AI providers
    const savedAi = safeLocalStorage.getItem(STORAGE_KEYS.CUSTOM_AI_PROVIDERS);
    if (savedAi) {
      setCustomAiProviders(validateAndProcessCurlProviders(savedAi, "AI"));
    }

    // Load selected AI provider
    const savedSelectedAi = safeLocalStorage.getItem(STORAGE_KEYS.SELECTED_AI_PROVIDER);
    if (savedSelectedAi) {
      try {
        setSelectedAIProvider(JSON.parse(savedSelectedAi));
      } catch { /* ignore */ }
    }

    // Load selected STT provider
    const savedSelectedStt = safeLocalStorage.getItem("imax_selected_stt_provider");
    if (savedSelectedStt) {
      try {
        setSelectedSttProvider(JSON.parse(savedSelectedStt));
      } catch { /* ignore */ }
    }

    // Load customizable state
    const customizableState = getCustomizableState();
    setCustomizable(customizableState);
    if (options.applyRuntime) {
      void applyRuntimeCustomizableState(customizableState);
    }
  };

  // Check backend health on mount + load synced settings
  useEffect(() => {
    const checkBackend = async () => {
      try {
        await checkHealth();
        setBackendConnected(true);
      } catch {
        setBackendConnected(false);
      }
    };
    loadData({ applyRuntime: true });
    checkBackend();
    // Load settings from backend (synced from Supabase) on first mount
    loadSettingsFromBackend().then(() => {
      // Re-read localStorage after backend values are applied
      loadData({ applyRuntime: true });
    }).catch(() => { /* backend may not be up yet */ });
    // Re-check every 30 seconds
    const interval = setInterval(checkBackend, 30000);
    return () => clearInterval(interval);
  }, []);

  // Sync selected AI to localStorage + backend
  useEffect(() => {
    if (selectedAIProvider.provider) {
      safeLocalStorage.setItem(
        STORAGE_KEYS.SELECTED_AI_PROVIDER,
        JSON.stringify(selectedAIProvider)
      );
      scheduleSyncToBackend();
    }
  }, [selectedAIProvider]);

  // Sync selected STT to localStorage + backend
  useEffect(() => {
    if (selectedSttProvider.provider) {
      safeLocalStorage.setItem(
        "imax_selected_stt_provider",
        JSON.stringify(selectedSttProvider)
      );
      scheduleSyncToBackend();
    }
  }, [selectedSttProvider]);

  // Check image support when provider changes
  useEffect(() => {
    const provider = allAiProviders.find(
      (p) => p.id === selectedAIProvider.provider
    );
    if (provider) {
      const hasImageSupport = provider.curl?.includes("{{IMAGE}}") ?? false;
      setSupportsImages(hasImageSupport);
    } else {
      setSupportsImages(true);
    }
  }, [selectedAIProvider.provider]);

  // Listen to storage events for real-time sync
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.SUPPORTS_IMAGES && e.newValue !== null) {
        setSupportsImagesState(e.newValue === "true");
      }
      if (
        e.key === STORAGE_KEYS.CUSTOM_AI_PROVIDERS ||
        e.key === STORAGE_KEYS.SELECTED_AI_PROVIDER ||
        e.key === STORAGE_KEYS.SCREENSHOT_CONFIG ||
        e.key === STORAGE_KEYS.CUSTOMIZABLE ||
        e.key === STORAGE_KEYS.CONTENT_PROTECTED ||
        e.key === STORAGE_KEYS.INVISIBLE_CURSOR
      ) {
        loadData({
          applyRuntime:
            e.key === STORAGE_KEYS.CUSTOMIZABLE ||
            e.key === STORAGE_KEYS.CONTENT_PROTECTED,
        });
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const allAiProviders: TYPE_PROVIDER[] = [...AI_PROVIDERS, ...customAiProviders];
  const allSttProviders: TYPE_PROVIDER[] = [
    ...SPEECH_TO_TEXT_PROVIDERS,
    ...customSttProviders,
  ];

  const onSetSelectedAIProvider = ({
    provider,
    variables,
  }: {
    provider: string;
    variables: Record<string, string>;
  }) => {
    if (provider && !allAiProviders.some((p) => p.id === provider)) {
      console.warn(`Invalid AI provider ID: ${provider}`);
      return;
    }
    const selectedProvider = allAiProviders.find((p) => p.id === provider);
    if (selectedProvider) {
      const hasImageSupport = selectedProvider.curl?.includes("{{IMAGE}}") ?? false;
      setSupportsImages(hasImageSupport);
    }
    setSelectedAIProvider({ provider, variables });
  };

  const onSetSelectedSttProvider = ({
    provider,
    variables,
  }: {
    provider: string;
    variables: Record<string, string>;
  }) => {
    if (provider && !allSttProviders.some((p) => p.id === provider)) {
      console.warn(`Invalid STT provider ID: ${provider}`);
      return;
    }
    setSelectedSttProvider({ provider, variables });
  };

  const toggleAppIconVisibility = async (isVisible: boolean) => {
    const newState = updateAppIconVisibility(isVisible);
    setCustomizable(newState);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("set_app_icon_visibility", { visible: isVisible });
    } catch {
      // Not in Tauri context
    }
  };

  const toggleAlwaysOnTop = async (isEnabled: boolean) => {
    const newState = updateAlwaysOnTop(isEnabled);
    setCustomizable(newState);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("set_always_on_top", { enabled: isEnabled });
    } catch {
      // Not in Tauri context
    }
  };

  const toggleAutostart = async (isEnabled: boolean) => {
    const newState = updateAutostart(isEnabled);
    setCustomizable(newState);
    try {
      const { enable, disable, isEnabled: getAutostartEnabled } = await import(
        "@tauri-apps/plugin-autostart"
      );
      const currentlyEnabled = await getAutostartEnabled();
      if (isEnabled && !currentlyEnabled) {
        await enable();
      } else if (!isEnabled && currentlyEnabled) {
        await disable();
      }
    } catch {
      // Plugin unavailable in browser/dev contexts.
    }
  };

  const toggleContentProtected = async (isEnabled: boolean) => {
    const newState = updateContentProtected(isEnabled);
    setCustomizable(newState);
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setContentProtected(isEnabled);
    } catch {
      // Not in Tauri context.
    }
  };

  const toggleInvisibleCursor = (isEnabled: boolean) => {
    const newState = updateInvisibleCursor(isEnabled);
    setCustomizable(newState);
  };

  const setCursorType = (type: CursorType) => {
    setCustomizable((prev) => ({ ...prev, cursor: { type } }));
    updateCursorType(type);
  };

  const value: IContextType = {
    systemPrompt,
    setSystemPrompt,
    allAiProviders,
    customAiProviders,
    selectedAIProvider,
    onSetSelectedAIProvider,
    allSttProviders,
    customSttProviders,
    selectedSttProvider,
    onSetSelectedSttProvider,
    screenshotConfiguration,
    setScreenshotConfiguration,
    customizable,
    toggleAppIconVisibility,
    toggleAlwaysOnTop,
    toggleAutostart,
    toggleContentProtected,
    toggleInvisibleCursor,
    loadData,
    supportsImages,
    setSupportsImages,
    backendConnected,
    setCursorType,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
