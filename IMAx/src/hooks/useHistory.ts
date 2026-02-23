import { useState, useCallback, useEffect } from "react";
import {
  fetchConversations,
  fetchConversation,
  deleteConversation,
  updateConversation,
  exportConversation,
} from "@/lib/api";
import type { ChatConversation } from "@/types/completion";

export const useHistory = () => {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const loadConversations = useCallback(async (search?: string) => {
    setIsLoading(true);
    try {
      const result = await fetchConversations({
        search: search || undefined,
        limit: 100,
      });
      setConversations(result.conversations || []);
    } catch (err) {
      console.error("Failed to load conversations:", err);
      setConversations([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const searchConversations = useCallback(
    async (query: string) => {
      setSearchQuery(query);
      await loadConversations(query);
    },
    [loadConversations]
  );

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
    loadConversations();
  }, [loadConversations]);

  return {
    conversations,
    isLoading,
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
