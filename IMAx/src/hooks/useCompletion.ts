import { useState, useCallback, useRef } from "react";
import { useApp } from "@/contexts/app.context";
import { api, fetchConversation, generateConversationTitle } from "@/lib/api";
import { generateId } from "@/lib";
import {
  MARKDOWN_FORMATTING_INSTRUCTIONS,
  getFileSizeLimit,
  formatFileSize,
  MAX_FILES,
  ATTACHMENT_RECENCY_LIMIT,
  isAllowedContextFile,
  normalizeFileMimeType,
  getBuiltInModePrompt,
} from "@/config";
import type { AttachedFile, ChatMessage } from "@/types/completion";
import { getResponseSettings } from "@/lib/storage/response-settings.storage";
import { publishSyncHeartbeat } from "@/lib/storage/sync-heartbeat";
import { useApiKeys } from "./useApiKeys";
import { useModes } from "./useModes";

const RECENT_CONTEXT_MESSAGE_COUNT = 6;
const LONG_TERM_SUMMARY_MAX_CHARS = 1200;

type SubmitMessageOptions = {
  rapid?: boolean;
  reasoning_effort?: string;
  web_search?: boolean;
  visibleText?: string;
  hiddenContext?: string;
  systemState?: string;
  suppressVisibleUserMessage?: boolean;
};

const compactText = (value: string, maxLength = 220): string => {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}...`;
};

const buildLongTermSummary = (messages: ChatMessage[]): string => {
  const visibleMessages = messages.filter(
    (message) => !message.ui_hidden && message.content.trim().length > 0,
  );
  if (visibleMessages.length === 0) return "";

  return compactText(
    visibleMessages
      .slice(-10)
      .map((message) => `${message.role}: ${compactText(message.content)}`)
      .join("\n"),
    LONG_TERM_SUMMARY_MAX_CHARS,
  );
};

export const useCompletion = (sessionId?: string | null) => {
  const { systemPrompt, selectedAIProvider } = useApp();
  const { getApiKey } = useApiKeys();
  const { activeMode } = useModes();

  const [input, setInput] = useState("");
  const [response, setResponse] = useState("");
  const [reasoningContent, setReasoningContent] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [meetingContextText, setMeetingContextText] = useState("");
  const [meetingContextFiles, setMeetingContextFiles] = useState<AttachedFile[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>([]);
  const [conversationSummary, setConversationSummary] = useState("");
  const [conversationTitle, setConversationTitle] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<Record<string, unknown> | null>(null);
  const titleGeneratedRef = useRef(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const clearState = useCallback(() => {
    setInput("");
    setResponse("");
    setReasoningContent("");
    setSources([]);
    setSearchQuery("");
    setError(null);
    setAttachedFiles([]);
    setMeetingContextText("");
    setMeetingContextFiles([]);
    setCurrentConversationId(null);
    setConversationHistory([]);
    setConversationSummary("");
    setConversationTitle(null);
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
    async (
      messageText?: string,
      extraFiles?: AttachedFile[],
      options?: SubmitMessageOptions,
    ) => {
      const text = messageText || input;
      // Merge state attachedFiles with any directly-provided extraFiles
      const allFiles = [...attachedFiles, ...(extraFiles || [])];
      const persistentContextText = meetingContextText.trim();
      const hasPersistentContext =
        persistentContextText.length > 0 || meetingContextFiles.length > 0;
      if (!text.trim() && allFiles.length === 0 && !hasPersistentContext) return;

      // Rapid mode: screenshot-and-send (Ctrl+Shift+X) — skip history for speed
      const isRapid = options?.rapid === true;
      const reasoningEffort = options?.reasoning_effort;
      const webSearch = options?.web_search;
      const visibleText = options?.visibleText ?? text;
      const hiddenContext = options?.hiddenContext?.trim();
      const systemState = options?.systemState?.trim();
      const suppressVisibleUserMessage =
        options?.suppressVisibleUserMessage === true;
      const modelText = [
        text.trim(),
        hiddenContext
          ? `[Current transcript]\n${hiddenContext}\n[End current transcript]`
          : "",
        systemState ? `[System state]\n${systemState}\n[End system state]` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      // Cancel any in-flight completion before starting a new one, so a
      // superseding turn (a follow-up question) replaces the current answer
      // instead of stacking a second one. The aborted stream throws AbortError
      // (swallowed in the catch below) and never appends an assistant message.
      abortControllerRef.current?.abort();

      setIsLoading(true);
      setError(null);
      setResponse("");
      setReasoningContent("");
      setSources([]);
      setSearchQuery("");

      const userMessage: ChatMessage = {
        id: generateId(),
        role: "user",
        content: suppressVisibleUserMessage ? modelText : visibleText || text,
        ui_hidden: suppressVisibleUserMessage,
        timestamp: Date.now(),
        attachedFiles: allFiles.length > 0 ? [...allFiles] : undefined,
      };

      setConversationHistory((prev) => [...prev, userMessage]);
      setInput("");
      setAttachedFiles([]);

      // ── Smart context window ──────────────────────────────────────
      // In rapid mode (Ctrl+Shift+X screenshots), skip history entirely —
      // each screenshot question is independent, and sending 20 old messages
      // with base64 images causes massive latency (17s+).
      let messages: {
        role: string;
        content: string;
        attached_files: { name: string; type: string; size: number; data: string }[];
      }[];

      const persistentContextMessage = hasPersistentContext
        ? {
            role: "user" as const,
            content:
              "[Persistent meeting context - use this as authoritative background for every answer]\n" +
              (persistentContextText ||
                "Use the attached persistent meeting context files for this response.") +
              "\n[End persistent meeting context]",
            attached_files: meetingContextFiles.map((f) => ({
              name: f.name,
              type: f.type,
              size: f.size,
              data: f.base64 || f.data || "",
            })),
          }
        : null;

      if (isRapid) {
        // Rapid mode: send ONLY the current message — no history, no old images
        messages = [
          ...(persistentContextMessage ? [persistentContextMessage] : []),
          {
          role: "user" as const,
          content: modelText,
          attached_files: allFiles.map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
            data: f.base64 || f.data || "",
          })),
          },
        ];
      } else {
        // Normal mode: full context window with smart attachment trimming
        const history = conversationHistory;
        const recentHistory = history.slice(-RECENT_CONTEXT_MESSAGE_COUNT);
        const olderHistory = history.slice(0, -RECENT_CONTEXT_MESSAGE_COUNT);
        const summary = buildLongTermSummary(olderHistory);
        setConversationSummary(summary);

        messages = recentHistory.map((msg, idx) => {
          const files = msg.attachedFiles || msg.attached_files || [];
          const isRecent = idx >= recentHistory.length - ATTACHMENT_RECENCY_LIMIT;
          return {
            role: msg.role,
            content: msg.content,
            attached_files: isRecent
              ? files.map((f) => ({
                  name: f.name,
                  type: f.type,
                  size: f.size,
                  data: f.base64 || f.data || "",
                }))
              : [],
          };
        });

        if (summary) {
          messages.unshift({
            role: "system",
            content:
              "[Long-term conversation summary]\n" +
              summary +
              "\n[End long-term conversation summary]",
            attached_files: [],
          });
        }

        // Keep persistent context immediately before the latest user prompt so it
        // remains high-salience for the model and survives attachment trimming.
        if (persistentContextMessage) messages.push(persistentContextMessage);

        messages.push({
          role: "user" as const,
          content: modelText,
          attached_files: allFiles.map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
            data: f.base64 || f.data || "",
          })),
        });
      }

      // Get provider config
      const providerKey = selectedAIProvider.provider || "openai";
      const variables = selectedAIProvider.variables || {};
      const model = variables.model || "gpt-4o";
      const apiKey = getApiKey(providerKey) || variables.api_key || "";

      // Get response settings and resolve language ID to display name
      const responseSettings = getResponseSettings();
      const { LANGUAGES } = await import("@/lib/response-settings.constants");
      const langOption = LANGUAGES.find((l: { id: string; name: string }) => l.id === responseSettings.language);
      const resolvedLanguage = langOption?.name || responseSettings.language;

      // Build enhanced system prompt
      let enhancedSystemPrompt: string;
      if (isRapid) {
        // Rapid screenshot mode: ultra-lean prompt — skip markdown, skip interview bloat
        enhancedSystemPrompt =
          "You are a fast visual analysis assistant. " +
          "Look at the attached screenshot and answer the question directly. " +
          "Give ONLY the answer — no explanation, no reasoning, no preamble. " +
          "If it's a multiple choice question, state the letter and the answer. " +
          "If it's a pattern/sequence, state the answer. " +
          "Be extremely concise (1-3 sentences max).";
      } else {
        const builtInModePrompt = getBuiltInModePrompt(activeMode);
        enhancedSystemPrompt = builtInModePrompt || systemPrompt || "You are a helpful AI assistant.";
        // Skip heavy markdown formatting for interview prompts (they need plain text + speed)
        const isInterviewMode = /interview|live.*interview|answer.*engine/i.test(enhancedSystemPrompt);
        if (!isInterviewMode) {
          enhancedSystemPrompt += "\n\n" + MARKDOWN_FORMATTING_INSTRUCTIONS;
        }
      }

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
            session_id: sessionId || undefined,
            mode_id: isRapid ? undefined : activeMode?.id, // skip mode resolution in rapid
            stream: true,
            response_length: isRapid ? "short" : responseSettings.responseLength,
            language: resolvedLanguage,
            // Don't cap max_tokens in rapid mode — reasoning models (o1, o3, gpt-5-nano)
            // use "reasoning tokens" that count against the budget BEFORE producing visible
            // output. With max_tokens=300, the model exhausts its budget on reasoning and
            // returns zero content. The "short" response_length instruction keeps output brief.
            rapid: isRapid || undefined, // tell backend to use detail:low for images
            reasoning_effort: reasoningEffort || undefined,
            web_search: webSearch || undefined,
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
            const convId = (doneData.conversation_id as string) || currentConversationId;
            if (doneData.conversation_id) {
              setCurrentConversationId(doneData.conversation_id as string);
            }
            if (doneData.conversation_title) {
              setConversationTitle(doneData.conversation_title as string);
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

            setConversationHistory((prev) => {
              const updated = [...prev, assistantMessage];

              // Auto-generate title via AI after enough user messages
              const convTitle = (doneData.conversation_title as string) || "";
              const isUntitled = !convTitle || convTitle === "Untitled";
              if (isUntitled && !titleGeneratedRef.current && convId) {
                const userMsgs = updated.filter((m) => m.role === "user" && !m.ui_hidden);
                // Trigger when: 2+ user messages, OR 1st message is long enough (>50 chars)
                const shouldGenerate = userMsgs.length >= 2 || (userMsgs.length === 1 && userMsgs[0].content.length > 50);
                if (shouldGenerate) {
                  titleGeneratedRef.current = true;
                  generateConversationTitle({
                    conversation_id: convId,
                    messages: userMsgs.map((m) => ({ role: m.role, content: m.content })),
                    provider_key: providerKey,
                    model,
                    api_key: apiKey || undefined,
                  })
                    .then((res) => {
                      if (res.title) {
                        setConversationTitle(res.title);
                      }
                    })
                    .catch((err) => {
                      console.warn("Auto-title generation failed:", err);
                      titleGeneratedRef.current = false; // allow retry
                    });
                }
              }

              return updated;
            });
            setMetadata(doneData);
            setResponse(""); // Clear streaming buffer — history now owns this message
            setReasoningContent(""); // Clear reasoning display after completion
            setSearchQuery(""); // Clear web search indicator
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
              return [...new Set(combined)]; // deduplicate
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
    [
      input,
      attachedFiles,
      meetingContextText,
      meetingContextFiles,
      conversationHistory,
      currentConversationId,
      systemPrompt,
      selectedAIProvider,
      sessionId,
      activeMode?.id,
      getApiKey,
    ]
  );

  const addFilesToState = useCallback(
    (
      files: File[],
      setTargetFiles: (updater: (prev: AttachedFile[]) => AttachedFile[]) => void,
      existingCount: number,
      limit = MAX_FILES,
    ) => {
      let availableSlots = Math.max(0, limit - existingCount);
      for (const file of files) {
        if (availableSlots <= 0) break;

        const normalizedType = normalizeFileMimeType(file.name, file.type);
        if (!isAllowedContextFile(file.name, file.type)) {
          console.warn(`[addFiles] Unsupported file type: ${file.type} (${file.name})`);
          continue;
        }

        const sizeLimit = getFileSizeLimit(normalizedType, file.name);
        if (file.size > sizeLimit) {
          console.warn(
            `[addFiles] File too large: ${file.name} (${formatFileSize(file.size)}) exceeds limit of ${formatFileSize(sizeLimit)}`
          );
          continue;
        }

        availableSlots -= 1;

        if (normalizedType.startsWith("image/")) {
          // Compress & resize images to reduce network payload.
          const img = new Image();
          const objectUrl = URL.createObjectURL(file);
          img.onload = () => {
            URL.revokeObjectURL(objectUrl);

            const MAX_DIM = 1024;
            let { width, height } = img;
            if (width > MAX_DIM || height > MAX_DIM) {
              const scale = MAX_DIM / Math.max(width, height);
              width = Math.round(width * scale);
              height = Math.round(height * scale);
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;
            ctx.drawImage(img, 0, 0, width, height);

            const outputType = normalizedType === "image/png" ? "image/png" : "image/jpeg";
            const quality = outputType === "image/jpeg" ? 0.8 : undefined;
            const dataUrl = canvas.toDataURL(outputType, quality);
            const base64 = dataUrl.split(",")[1];

            const attachedFile: AttachedFile = {
              id: generateId(),
              name: file.name,
              type: outputType,
              base64,
              size: Math.round(base64.length * 0.75),
            };
            setTargetFiles((prev) => (prev.length < limit ? [...prev, attachedFile] : prev));
          };
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            const reader = new FileReader();
            reader.onload = () => {
              const base64 = (reader.result as string).split(",")[1];
              setTargetFiles((prev) =>
                prev.length < limit
                  ? [...prev, { id: generateId(), name: file.name, type: normalizedType, base64, size: file.size }]
                  : prev
              );
            };
            reader.readAsDataURL(file);
          };
          img.src = objectUrl;
        } else {
          const reader = new FileReader();
          reader.onload = () => {
            const base64 = (reader.result as string).split(",")[1];
            const attachedFile: AttachedFile = {
              id: generateId(),
              name: file.name,
              type: normalizedType,
              base64,
              size: file.size,
            };
            setTargetFiles((prev) => (prev.length < limit ? [...prev, attachedFile] : prev));
          };
          reader.readAsDataURL(file);
        }
      }
    },
    []
  );

  const addFiles = useCallback(
    (files: File[]) => {
      addFilesToState(files, setAttachedFiles, attachedFiles.length);
    },
    [addFilesToState, attachedFiles.length]
  );

  const addMeetingContextFiles = useCallback(
    (files: File[]) => {
      addFilesToState(files, setMeetingContextFiles, meetingContextFiles.length);
    },
    [addFilesToState, meetingContextFiles.length]
  );

  const removeFile = useCallback((id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const removeMeetingContextFile = useCallback((id: string) => {
    setMeetingContextFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearMeetingContext = useCallback(() => {
    setMeetingContextText("");
    setMeetingContextFiles([]);
  }, []);

  /** Load an existing conversation from the backend and populate history. */
  const loadConversation = useCallback(async (conversationId: string) => {
    try {
      const result = await fetchConversation(conversationId);
      const msgs: ChatMessage[] = (result.messages || []).map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.created_at ? new Date(m.created_at).getTime() : undefined,
        attached_files: m.attached_files,
        input_tokens: m.input_tokens,
        output_tokens: m.output_tokens,
        cost_usd: m.cost_usd,
        model_used: m.model_used,
        provider_key: m.provider_key,
        latency_ms: m.latency_ms,
        finish_reason: m.finish_reason,
        created_at: m.created_at,
      }));

      setCurrentConversationId(conversationId);
      setConversationHistory(msgs);
      setConversationSummary(
        buildLongTermSummary(msgs.slice(0, -RECENT_CONTEXT_MESSAGE_COUNT)),
      );
      setResponse("");
      setError(null);
      setInput("");
      setAttachedFiles([]);
    } catch (err: any) {
      setError(err.message || "Failed to load conversation");
    }
  }, []);

  /** Start a brand-new conversation (clears everything). */
  const startNewConversation = useCallback(() => {
    setCurrentConversationId(null);
    setConversationHistory([]);
    setConversationSummary("");
    setConversationTitle(null);
    setResponse("");
    setReasoningContent("");
    setSources([]);
    setSearchQuery("");
    setError(null);
    setInput("");
    setAttachedFiles([]);
    setMetadata(null);
    titleGeneratedRef.current = false;
  }, []);

  return {
    input,
    setInput,
    response,
    reasoningContent,
    sources,
    searchQuery,
    isLoading,
    error,
    attachedFiles,
    meetingContextText,
    setMeetingContextText,
    meetingContextFiles,
    currentConversationId,
    conversationHistory,
    conversationSummary,
    conversationTitle,
    metadata,
    submitMessage,
    stopGeneration,
    clearState,
    addFiles,
    removeFile,
    addMeetingContextFiles,
    removeMeetingContextFile,
    clearMeetingContext,
    loadConversation,
    startNewConversation,
  };
};
