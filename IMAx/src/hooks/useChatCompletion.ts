import { useState, useCallback, useRef, useEffect } from "react";
import { useApp } from "@/contexts/app.context";
import { api, fetchConversation } from "@/lib/api";
import { generateId } from "@/lib";
import { MARKDOWN_FORMATTING_INSTRUCTIONS, MAX_CONTEXT_MESSAGES, ATTACHMENT_RECENCY_LIMIT } from "@/config";
import type { AttachedFile, ChatMessage } from "@/types/completion";
import { getResponseSettings } from "@/lib/storage/response-settings.storage";
import { publishSyncHeartbeat } from "@/lib/storage/sync-heartbeat";
import { useApiKeys } from "./useApiKeys";
import { useModes } from "./useModes";

export const useChatCompletion = (
  conversationId: string,
  options?: { enabled?: boolean }
) => {
  const enabled = options?.enabled ?? true;
  const { systemPrompt, selectedAIProvider } = useApp();
  const { getApiKey } = useApiKeys();
  const { activeMode } = useModes();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [response, setResponse] = useState("");
  const [reasoningContent, setReasoningContent] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [conversationTitle, setConversationTitle] = useState("");

  const abortControllerRef = useRef<AbortController | null>(null);

  // Load existing conversation
  const loadConversation = useCallback(async () => {
    if (!enabled || !conversationId) return;
    try {
      const result = await fetchConversation(conversationId);
      if (result?.conversation) {
        setConversationTitle(result.conversation.title);
      }
      if (result?.messages) {
        setMessages(
          result.messages.map((msg: any) => ({
            id: msg.id,
            role: msg.role,
            content: msg.content,
            timestamp: new Date(msg.created_at).getTime(),
            input_tokens: msg.input_tokens,
            output_tokens: msg.output_tokens,
            cost_usd: msg.cost_usd,
            model_used: msg.model_used,
            provider_key: msg.provider_key,
            latency_ms: msg.latency_ms,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to load conversation:", err);
    }
  }, [conversationId, enabled]);

  useEffect(() => {
    if (!enabled) return;
    loadConversation();
  }, [enabled, loadConversation]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  }, []);

  const submitMessage = useCallback(
    async (messageText?: string, options?: { reasoning_effort?: string; web_search?: boolean }) => {
      if (!enabled) return;
      const text = messageText || input;
      const reasoningEffort = options?.reasoning_effort;
      const webSearch = options?.web_search;
      if (!text.trim() && attachedFiles.length === 0) return;

      setIsLoading(true);
      setError(null);
      setResponse("");
      setReasoningContent("");
      setSources([]);
      setSearchQuery("");

      const userMessage: ChatMessage = {
        id: generateId(),
        role: "user",
        content: text,
        timestamp: Date.now(),
        attachedFiles: attachedFiles.length > 0 ? [...attachedFiles] : undefined,
      };

      setMessages((prev) => [...prev, userMessage]);
      setInput("");
      setAttachedFiles([]);

      // ── Smart context window ──────────────────────────────────────
      const total = messages.length;
      const windowStart = Math.max(0, total - MAX_CONTEXT_MESSAGES);
      const recentMessages = messages.slice(windowStart);
      const droppedCount = total - recentMessages.length;
      const contextPrefix = droppedCount > 0
        ? `[Context: ${droppedCount} earlier messages omitted for brevity]\n\n`
        : "";

      const allMessages = recentMessages.map((msg, idx) => {
        const isRecent = idx >= recentMessages.length - ATTACHMENT_RECENCY_LIMIT;
        return {
          role: msg.role,
          content: msg.content,
          attached_files: isRecent
            ? (msg.attachedFiles || msg.attached_files || []).map((f: any) => ({
                name: f.name, type: f.type, size: f.size, data: f.base64 || f.data || "",
              }))
            : [],
        };
      });

      // Inject dropped-context note
      if (contextPrefix && allMessages.length > 0) {
        allMessages[0] = { ...allMessages[0], content: contextPrefix + allMessages[0].content };
      }

      // Append the new user message
      allMessages.push({
        role: "user" as const,
        content: text,
        attached_files: attachedFiles.map((f) => ({
          name: f.name,
          type: f.type,
          size: f.size,
          data: f.base64 || f.data || "",
        })),
      });

      const providerKey = selectedAIProvider.provider || "openai";
      const variables = selectedAIProvider.variables || {};
      const model = variables.model || "gpt-4o";
      const apiKey = getApiKey(providerKey) || variables.api_key || "";
      const responseSettings = getResponseSettings();

      let enhancedSystemPrompt = systemPrompt || "You are a helpful AI assistant.";
      // Skip heavy markdown formatting for interview prompts (they need plain text + speed)
      const isInterviewMode = /interview|live.*interview|answer.*engine/i.test(enhancedSystemPrompt);
      if (!isInterviewMode) {
        enhancedSystemPrompt += "\n\n" + MARKDOWN_FORMATTING_INSTRUCTIONS;
      }

      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      let fullResponse = "";

      try {
        await api.streamChat(
          {
            provider_key: providerKey,
            model,
            messages: allMessages,
            system_prompt: enhancedSystemPrompt,
            api_key: apiKey || undefined,
            conversation_id: conversationId,
            mode_id: activeMode?.id || undefined,
            stream: true,
            response_length: responseSettings.responseLength,
            language: responseSettings.language,
            reasoning_effort: reasoningEffort || undefined,
            web_search: webSearch || undefined,
          },
          (content) => {
            fullResponse += content;
            setResponse(fullResponse);
          },
          (_meta) => {},
          (errorMsg) => {
            setError(errorMsg);
            setIsLoading(false);
          },
          (doneData) => {
            const assistantMessage: ChatMessage = {
              id: (doneData.message_id as string) || generateId(),
              role: "assistant",
              content: fullResponse,
              timestamp: Date.now(),
              input_tokens: doneData.input_tokens as number,
              output_tokens: doneData.output_tokens as number,
              cost_usd: doneData.cost_usd as number,
              model_used: doneData.model as string,
              provider_key: doneData.provider as string,
              latency_ms: doneData.latency_ms as number,
            };
            setMessages((prev) => [...prev, assistantMessage]);
            setResponse("");
            setReasoningContent("");
            setSearchQuery("");
            setIsLoading(false);
            publishSyncHeartbeat("chat-complete");
          },
          abortController.signal,
          // onReasoning
          (reasoning) => {
            setReasoningContent((prev) => prev + reasoning);
          },
          // onSources
          (newSources) => {
            setSources((prev) => {
              const combined = [...prev, ...newSources];
              return [...new Set(combined)];
            });
          },
          // onSearching
          (query, status) => {
            if (status === "completed") {
              setSearchQuery("");
            } else if (query) {
              setSearchQuery(query);
            }
          },
        );
      } catch (err: any) {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to get response");
        }
        setIsLoading(false);
      }
    },
    [enabled, input, attachedFiles, messages, conversationId, systemPrompt, selectedAIProvider, activeMode]
  );

  const addFiles = useCallback(
    (files: File[]) => {
      for (const file of files) {
        if (attachedFiles.length >= 6) break;
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          setAttachedFiles((prev) => [
            ...prev,
            {
              id: generateId(),
              name: file.name,
              type: file.type,
              base64,
              size: file.size,
            },
          ]);
        };
        reader.readAsDataURL(file);
      }
    },
    [attachedFiles]
  );

  const removeFile = useCallback((id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  return {
    messages,
    input,
    setInput,
    response,
    reasoningContent,
    sources,
    searchQuery,
    isLoading,
    error,
    attachedFiles,
    conversationTitle,
    submitMessage,
    stopGeneration,
    addFiles,
    removeFile,
    loadConversation,
  };
};
