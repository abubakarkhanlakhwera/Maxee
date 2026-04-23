import { useState, useCallback, useEffect, useRef } from "react";
import { safeLocalStorage } from "@/lib";
import { api } from "@/lib/api";
import type { Mode, QuickAction } from "@/types/modes";

const ACTIVE_MODE_KEY = "imax_active_mode";

/**
 * Manages modes fetched from backend `/api/modes`.
 * Provides active mode, quick actions, and mode metadata for the overlay.
 */
export const useModes = () => {
  const [modes, setModes] = useState<Mode[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeModeId, setActiveModeId] = useState<string>(
    () => safeLocalStorage.getItem(ACTIVE_MODE_KEY) || ""
  );
  const loadedRef = useRef(false);

  const loadModes = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await api.get<Mode[]>("/api/modes");
      const list = Array.isArray(data) ? data : (data as any).modes ?? [];
      setModes(list);

      // If no active mode set, pick the first active mode
      if (!activeModeId && list.length > 0) {
        const first = list.find((m: Mode) => m.is_active) || list[0];
        setActiveModeId(first.id);
        safeLocalStorage.setItem(ACTIVE_MODE_KEY, first.id);
      }
    } catch (err) {
      console.error("[useModes] Failed to load modes:", err);
    } finally {
      setIsLoading(false);
    }
  }, [activeModeId]);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const attemptLoad = async () => {
      if (cancelled || loadedRef.current) return;
      if (!api.hasAuthSession()) {
        setIsLoading(false);
        retryTimer = setTimeout(() => {
          void attemptLoad();
        }, 300);
        return;
      }

      loadedRef.current = true;
      await loadModes();
    };

    void attemptLoad();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [loadModes]);

  const activeMode =
    modes.find((m) => m.id === activeModeId) || modes[0] || null;

  const selectedMode = activeMode
    ? { ...activeMode, isDefault: activeMode.is_built_in }
    : {
        id: "mode-general",
        name: "General",
        description: "General-purpose AI assistant",
        isDefault: true,
        is_built_in: true,
        is_active: true,
        quick_actions: [] as QuickAction[],
        user_id: "",
        system_prompt_id: null,
        sort_order: 0,
        created_at: "",
        updated_at: "",
      };

  const selectMode = useCallback((modeId: string) => {
    setActiveModeId(modeId);
    safeLocalStorage.setItem(ACTIVE_MODE_KEY, modeId);
  }, []);

  const getQuickActions = useCallback((): QuickAction[] => {
    return activeMode?.quick_actions ?? [];
  }, [activeMode]);

  const getSystemPrompt = useCallback((): string | null => {
    return activeMode?.system_prompt_id ?? null;
  }, [activeMode]);

  const createMode = useCallback(
    async (data: {
      name: string;
      description?: string;
      system_prompt_id?: string;
      quick_actions?: QuickAction[];
    }) => {
      try {
        const created = await api.post<Mode>("/api/modes", data);
        setModes((prev) => [...prev, created]);
        return created;
      } catch (err) {
        console.error("[useModes] Failed to create mode:", err);
        return null;
      }
    },
    []
  );

  const updateMode = useCallback(
    async (
      modeId: string,
      data: Partial<{
        name: string;
        description: string;
        system_prompt_id: string;
        quick_actions: QuickAction[];
        is_active: boolean;
        sort_order: number;
      }>
    ) => {
      try {
        const updated = await api.put<Mode>(`/api/modes/${modeId}`, data);
        setModes((prev) => prev.map((m) => (m.id === modeId ? updated : m)));
        return updated;
      } catch (err) {
        console.error("[useModes] Failed to update mode:", err);
        return null;
      }
    },
    []
  );

  const deleteMode = useCallback(
    async (modeId: string) => {
      try {
        await api.delete(`/api/modes/${modeId}`);
        setModes((prev) => prev.filter((m) => m.id !== modeId));
        if (activeModeId === modeId) {
          const remaining = modes.filter((m) => m.id !== modeId);
          const next = remaining.find((m) => m.is_active) || remaining[0];
          if (next) {
            selectMode(next.id);
          }
        }
        return true;
      } catch (err) {
        console.error("[useModes] Failed to delete mode:", err);
        return false;
      }
    },
    [activeModeId, modes, selectMode]
  );

  return {
    modes,
    selectedMode,
    selectedModeId: activeModeId,
    activeMode,
    isLoading,
    selectMode,
    getQuickActions,
    getSystemPrompt,
    createMode,
    updateMode,
    deleteMode,
    loadModes,
  };
};
