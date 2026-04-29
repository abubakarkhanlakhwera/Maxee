import { useState, useCallback, useEffect } from "react";
import {
  fetchConversations,
  fetchConversation,
  deleteConversation,
  updateConversation,
  exportConversation,
} from "@/lib/api";
import type { ChatConversation } from "@/types/completion";

const PAGE_SIZE = 30;

export const useHistory = (options?: { enabled?: boolean }) => {
  const enabled = options?.enabled ?? true;
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  const loadConversations = useCallback(async (
    search?: string,
    options?: { append?: boolean; offset?: number }
  ) => {
    if (!enabled) return;
    const append = options?.append ?? false;
    const nextOffset = options?.offset ?? 0;
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }
    try {
      const result = await fetchConversations({
        search: search || undefined,
        limit: PAGE_SIZE,
        offset: nextOffset,
      });
      const items = result.conversations || [];
      setConversations((prev) => (append ? [...prev, ...items] : items));
      setOffset(nextOffset + items.length);
      setHasMore(items.length === PAGE_SIZE);
    } catch (err) {
      console.error("Failed to load conversations:", err);
      if (!append) setConversations([]);
      setHasMore(false);
    } finally {
      if (append) {
        setIsLoadingMore(false);
      } else {
        setIsLoading(false);
      }
    }
  }, [enabled]);

  const searchConversations = useCallback(
    async (query: string) => {
      setSearchQuery(query);
      if (!enabled) return;
      await loadConversations(query, { append: false, offset: 0 });
    },
    [enabled, loadConversations]
  );

  const loadMoreConversations = useCallback(async () => {
    if (!enabled || isLoading || isLoadingMore || !hasMore) return;
    await loadConversations(searchQuery || undefined, {
      append: true,
      offset,
    });
  }, [enabled, hasMore, isLoading, isLoadingMore, loadConversations, offset, searchQuery]);

  const removeConversation = useCallback(
    async (id: string) => {
      try {
        await deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
      } catch (err) {
        console.error("Failed to delete conversation:", err);
      }
    },
    []
  );

  const togglePin = useCallback(async (id: string) => {
    try {
      const conv = conversations.find((c) => c.id === id);
      if (!conv) return;
      await updateConversation(id, { pinned: !conv.pinned });
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
      );
    } catch (err) {
      console.error("Failed to toggle pin:", err);
    }
  }, [conversations]);

  const archiveConversation = useCallback(
    async (id: string) => {
      try {
        await updateConversation(id, { archived: true });
        setConversations((prev) => prev.filter((c) => c.id !== id));
      } catch (err) {
        console.error("Failed to archive conversation:", err);
      }
    },
    []
  );

  const downloadConversation = useCallback(async (id: string) => {
    try {
      const result = await exportConversation(id);
      const blob = new Blob([result.markdown], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${result.title || "conversation"}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to export conversation:", err);
    }
  }, []);

  const getConversation = useCallback(async (id: string) => {
    try {
      return await fetchConversation(id);
    } catch (err) {
      console.error("Failed to get conversation:", err);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    loadConversations(undefined, { append: false, offset: 0 });
  }, [enabled, loadConversations]);

  return {
    conversations,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMoreConversations,
    searchQuery,
    searchConversations,
    loadConversations,
    removeConversation,
    togglePin,
    archiveConversation,
    downloadConversation,
    getConversation,
  };
};
