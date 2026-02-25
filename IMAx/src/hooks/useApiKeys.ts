import { useState, useEffect, useCallback } from "react";
import { safeLocalStorage } from "@/lib";
import { STORAGE_KEYS } from "@/config";

export type ApiKeysMap = Record<string, string>;

/**
 * Manages API keys for all providers in localStorage.
 * Keys are stored as { openai: "sk-...", claude: "sk-ant-...", ... }
 */
export const useApiKeys = () => {
  const [apiKeys, setApiKeys] = useState<ApiKeysMap>(() => {
    const stored = safeLocalStorage.getItem(STORAGE_KEYS.API_KEYS);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        return {};
      }
    }
    return {};
  });

  // Persist to localStorage whenever apiKeys change
  useEffect(() => {
    safeLocalStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(apiKeys));
  }, [apiKeys]);

  // Listen for cross-tab storage changes
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.API_KEYS && e.newValue) {
        try {
          setApiKeys(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const setApiKey = useCallback((providerId: string, key: string) => {
    setApiKeys((prev) => {
      if (key) {
        return { ...prev, [providerId]: key };
      }
      // Remove key if empty
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
  }, []);

  const getApiKey = useCallback(
    (providerId: string): string => {
      return apiKeys[providerId] || "";
    },
    [apiKeys]
  );

  const hasApiKey = useCallback(
    (providerId: string): boolean => {
      return !!apiKeys[providerId]?.trim();
    },
    [apiKeys]
  );

  return {
    apiKeys,
    setApiKey,
    getApiKey,
    hasApiKey,
  };
};
