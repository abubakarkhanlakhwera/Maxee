/**
 * useThreads — Manages chat thread (conversation) list.
 * Fetches threads from the backend, supports refresh, delete, and pin.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import {
  api,
  fetchConversations,
  deleteConversation,
  updateConversation,
} from "@/lib/api";

export interface ThreadSummary {
  id: string;
  title: string;
  message_count: number;
  total_cost_usd: number;
  pinned: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export const useThreads = (options?: { enabled?: boolean }) => {
  const enabled = options?.enabled ?? true;
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    // Skip API call if not authenticated — avoids 401 spam from overlay window
    if (!api.hasAuthSession()) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchConversations({ limit: 30 });
      const items: ThreadSummary[] = (result.conversations || []).map(
        (c: any) => ({
          id: c.id,
          title: c.title || "New Conversation",
          message_count: c.message_count || 0,
          total_cost_usd: c.total_cost_usd || 0,
          pinned: c.pinned || false,
          archived: c.archived || false,
          created_at: c.created_at,
          updated_at: c.updated_at,
        }),
      );
      setThreads(items);
    } catch (err: any) {
      setError(err.message || "Failed to load threads");
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  // Load once on mount
  useEffect(() => {
    if (!enabled) return;
    if (!loadedRef.current) {
      loadedRef.current = true;
      refresh();
    }
  }, [enabled, refresh]);

  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteConversation(id);
        setThreads((prev) => prev.filter((t) => t.id !== id));
      } catch (err: any) {
        setError(err.message || "Failed to delete thread");
      }
    },
    [],
  );

  const togglePin = useCallback(async (id: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)),
    );
    try {
      const thread = threads.find((t) => t.id === id);
      if (thread) {
        await updateConversation(id, { pinned: !thread.pinned });
      }
    } catch {
      // Revert on error
      refresh();
    }
  }, [threads, refresh]);

  return {
    threads,
    isLoading,
    error,
    refresh,
    remove,
    togglePin,
  };
};
