import { useState, useCallback, useEffect } from "react";
import {
  fetchSystemPrompts,
  createSystemPrompt as apiCreatePrompt,
  updateSystemPrompt as apiUpdatePrompt,
  deleteSystemPrompt as apiDeletePrompt,
} from "@/lib/api";
import { STORAGE_KEYS, DEFAULT_SYSTEM_PROMPT } from "@/config";
import { safeLocalStorage } from "@/lib";
import { useApp } from "@/contexts/app.context";
import { scheduleSyncToBackend } from "@/lib/storage/settings-sync";
import type { SystemPrompt } from "@/types/system-prompts";

export const useSystemPrompts = () => {
  const { setSystemPrompt } = useApp();
  const [prompts, setPrompts] = useState<SystemPrompt[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(
    safeLocalStorage.getItem(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID)
  );

  const loadPrompts = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await fetchSystemPrompts();
      setPrompts(result.prompts || []);
    } catch (err) {
      console.error("Failed to load system prompts:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createPrompt = useCallback(
    async (data: { name: string; prompt: string; is_default?: boolean }) => {
      try {
        const newPrompt = await apiCreatePrompt(data);
        setPrompts((prev) => [...prev, newPrompt as SystemPrompt]);
        return newPrompt;
      } catch (err) {
        console.error("Failed to create system prompt:", err);
        throw err;
      }
    },
    []
  );

  const editPrompt = useCallback(
    async (
      id: string,
      data: { name?: string; prompt?: string; is_default?: boolean }
    ) => {
      try {
        const updated = await apiUpdatePrompt(id, data);
        setPrompts((prev) =>
          prev.map((p) => (p.id === id ? { ...p, ...(updated as Record<string, unknown>) } : p))
        );
        return updated;
      } catch (err) {
        console.error("Failed to update system prompt:", err);
        throw err;
      }
    },
    []
  );

  const removePrompt = useCallback(
    async (id: string) => {
      try {
        await apiDeletePrompt(id);
        setPrompts((prev) => prev.filter((p) => p.id !== id));
        if (selectedPromptId === id) {
          selectPrompt(null);
        }
      } catch (err) {
        console.error("Failed to delete system prompt:", err);
      }
    },
    [selectedPromptId]
  );

  const selectPrompt = useCallback(
    (id: string | null) => {
      setSelectedPromptId(id);
      if (id) {
        safeLocalStorage.setItem(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID, id);
        const prompt = prompts.find((p) => p.id === id);
        if (prompt) {
          setSystemPrompt(prompt.prompt);
        }
      } else {
        safeLocalStorage.removeItem(STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID);
        setSystemPrompt(DEFAULT_SYSTEM_PROMPT);
      }
      scheduleSyncToBackend();
    },
    [prompts, setSystemPrompt]
  );

  // Load prompts on mount and apply selected prompt
  useEffect(() => {
    loadPrompts();
  }, [loadPrompts]);

  useEffect(() => {
    if (selectedPromptId && prompts.length > 0) {
      const prompt = prompts.find((p) => p.id === selectedPromptId);
      if (prompt) {
        setSystemPrompt(prompt.prompt);
      }
    }
  }, [prompts, selectedPromptId, setSystemPrompt]);

  return {
    prompts,
    isLoading,
    selectedPromptId,
    loadPrompts,
    createPrompt,
    editPrompt,
    removePrompt,
    selectPrompt,
  };
};
