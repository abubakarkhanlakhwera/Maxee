import { useState, useCallback, useRef } from "react";
import { useApp } from "@/contexts/app.context";
import { api } from "@/lib/api";
import { generateId } from "@/lib";
import { MARKDOWN_FORMATTING_INSTRUCTIONS } from "@/config";
import type { AttachedFile, ChatMessage } from "@/types/completion";
import { getResponseSettings } from "@/lib/storage/response-settings.storage";
import { useApiKeys } from "./useApiKeys";

export const useCompletion = () => {
  const { systemPrompt, selectedAIProvider } = useApp();
  const { getApiKey } = useApiKeys();

  const [input, setInput] = useState("");
  const [response, setResponse] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>([]);
  const [metadata, setMetadata] = useState<Record<string, unknown> | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const clearState = useCallback(() => {
    setInput("");
    setResponse("");
    setError(null);
    setAttachedFiles([]);
    setCurrentConversationId(null);
    setConversationHistory([]);
    setMetadata(null);
  }, []);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  }, []);

  const submitMessage = useCallback(
    async (messageText?: string) => {
      const text = messageText || input;
      if (!text.trim() && attachedFiles.length === 0) return;

      setIsLoading(true);
      setError(null);
      setResponse("");

      const userMessage: ChatMessage = {
        id: generateId(),
        role: "user",
        content: text,
        timestamp: Date.now(),
        attachedFiles: attachedFiles.length > 0 ? [...attachedFiles] : undefined,
      };

      setConversationHistory((prev) => [...prev, userMessage]);
      setInput("");
      setAttachedFiles([]);

      // Build messages for API
      const messages = [
        ...conversationHistory.map((msg) => ({
          role: msg.role,
          content: msg.content,
          attached_files: (msg.attachedFiles || msg.attached_files || []).map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
            data: f.base64 || f.data || "",
          })),
        })),
        {
          role: "user" as const,
          content: text,
          attached_files: attachedFiles.map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
            data: f.base64 || f.data || "",
          })),
        },
      ];

      // Get provider config
      const providerKey = selectedAIProvider.provider || "openai";
      const variables = selectedAIProvider.variables || {};
      const model = variables.model || "gpt-4o";
      const apiKey = getApiKey(providerKey) || variables.api_key || "";

      // Get response settings
      const responseSettings = getResponseSettings();

      // Build enhanced system prompt
      let enhancedSystemPrompt = systemPrompt || "You are a helpful AI assistant.";
      enhancedSystemPrompt += "\n\n" + MARKDOWN_FORMATTING_INSTRUCTIONS;

      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      let fullResponse = "";

      try {
        await api.streamChat(
          {
            provider_key: providerKey,
            model,
            messages,
            system_prompt: enhancedSystemPrompt,
            api_key: apiKey || undefined,
            conversation_id: currentConversationId || undefined,
            stream: true,
            response_length: responseSettings.responseLength,
            language: responseSettings.language,
          },
          // onContent
          (content) => {
            fullResponse += content;
            setResponse(fullResponse);
          },
          // onMetadata
          (meta) => {
            if (meta.conversation_id) {
              setCurrentConversationId(meta.conversation_id as string);
            }
          },
          // onError
          (errorMsg) => {
            setError(errorMsg);
            setIsLoading(false);
          },
          // onDone
          (doneData) => {
            if (doneData.conversation_id) {
              setCurrentConversationId(doneData.conversation_id as string);
            }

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

            setConversationHistory((prev) => [...prev, assistantMessage]);
            setMetadata(doneData);
            setIsLoading(false);
          },
          abortController.signal
        );
      } catch (err: any) {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to get response");
        }
        setIsLoading(false);
      }
    },
    [input, attachedFiles, conversationHistory, currentConversationId, systemPrompt, selectedAIProvider]
  );

  const addFiles = useCallback(
    (files: File[]) => {
      const newFiles: AttachedFile[] = [];
      for (const file of files) {
        if (attachedFiles.length + newFiles.length >= 6) break;

        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          const attachedFile: AttachedFile = {
            id: generateId(),
            name: file.name,
            type: file.type,
            base64,
            size: file.size,
          };
          setAttachedFiles((prev) => [...prev, attachedFile]);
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
    input,
    setInput,
    response,
    isLoading,
    error,
    attachedFiles,
    currentConversationId,
    conversationHistory,
    metadata,
    submitMessage,
    stopGeneration,
    clearState,
    addFiles,
    removeFile,
  };
};
