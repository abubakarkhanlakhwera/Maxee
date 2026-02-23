// Completion-related types

export interface AttachedFile {
  id: string;
  name: string;
  type: string;
  base64: string;
  size: number;
  data?: string; // alias for base64 (backend compatibility)
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: number;
  attached_files?: AttachedFile[];
  attachedFiles?: AttachedFile[];
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
  model_used?: string;
  provider_key?: string;
  latency_ms?: number;
  finish_reason?: string;
  created_at?: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  provider_key?: string;
  model?: string;
  message_count: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cost_usd: number;
  pinned: boolean;
  archived: boolean;
  messages: ChatMessage[];
  created_at: string;
  updated_at: string;
}

export interface CompletionState {
  input: string;
  response: string;
  isLoading: boolean;
  error: string | null;
  attachedFiles: AttachedFile[];
  currentConversationId: string | null;
  conversationHistory: ChatMessage[];
}

export interface StreamChunk {
  type: "content" | "metadata" | "error" | "done";
  content?: string;
  metadata?: Record<string, unknown>;
  error?: string;
}

// Provider message format
export interface Message {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<{
        type: string;
        text?: string;
        image_url?: { url: string };
        source?: any;
        inline_data?: any;
      }>;
}
