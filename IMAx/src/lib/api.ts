// IMAx API Client - communicates with FastAPI backend
import { getBackendUrl } from "@/config/constants";
import type {
  AuthSession,
  HealthStatus,
  SyncState,
  SyncTestResult,
  SyncTriggerResult,
} from "@/types/sync";

class ApiClient {
  private getBaseUrl(): string {
    return getBackendUrl();
  }

  /**
   * Get the Authorization header from the cached auth session.
   * Returns empty object for /api/auth/* endpoints (no auth needed).
   */
  private getAuthHeaders(path: string): Record<string, string> {
    // Skip auth for authentication endpoints
    if (path.startsWith("/api/auth")) {
      return {};
    }

    try {
      const raw = localStorage.getItem("imax_auth_session");
      if (raw) {
        const session = JSON.parse(raw);
        const token = session?.accessToken || session?.access_token;
        if (token) {
          return { Authorization: `Bearer ${token}` };
        }
      }
    } catch {
      // Invalid session data — silently ignore
    }

    // No token available — request will get 401 from backend
    return {};
  }

  /**
   * Handle 401 responses by redirecting to auth page.
   */
  private handleUnauthorized(path: string): void {
    if (!path.startsWith("/api/auth") && typeof window !== "undefined") {
      // Clear stale session and redirect to login
      localStorage.removeItem("imax_auth_session");
      window.location.href = "/auth";
    }
  }

  async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(path, this.getBaseUrl());
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    const res = await fetch(url.toString(), {
      headers: { ...this.getAuthHeaders(path) },
    });
    if (res.status === 401) this.handleUnauthorized(path);
    if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.getBaseUrl()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.getAuthHeaders(path) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) this.handleUnauthorized(path);
    if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async patch<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.getBaseUrl()}${path}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...this.getAuthHeaders(path) },
      body: JSON.stringify(body),
    });
    if (res.status === 401) this.handleUnauthorized(path);
    if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async put<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.getBaseUrl()}${path}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...this.getAuthHeaders(path) },
      body: JSON.stringify(body),
    });
    if (res.status === 401) this.handleUnauthorized(path);
    if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async delete(path: string): Promise<void> {
    const res = await fetch(`${this.getBaseUrl()}${path}`, {
      method: "DELETE",
      headers: { ...this.getAuthHeaders(path) },
    });
    if (res.status === 401) this.handleUnauthorized(path);
    if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  }

  // Stream SSE from the chat endpoint
  async streamChat(
    body: Record<string, unknown>,
    onContent: (content: string) => void,
    onMetadata: (metadata: Record<string, unknown>) => void,
    onError: (error: string) => void,
    onDone: (data: Record<string, unknown>) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const chatPath = "/api/chat/completions";
    const res = await fetch(`${this.getBaseUrl()}${chatPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...this.getAuthHeaders(chatPath) },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const text = await res.text();
      onError(`API error ${res.status}: ${text}`);
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) {
      onError("No response body");
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let conversationId: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("event: ")) {
          // event type line, skip
          continue;
        }
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6).trim();
        if (!data) continue;

        try {
          const parsed = JSON.parse(data);

          if (parsed.type === "conversation_id" || parsed.conversation_id) {
            conversationId = parsed.conversation_id;
            onMetadata({ conversation_id: conversationId, type: "conversation_id" });
          } else if (parsed.content !== undefined) {
            onContent(parsed.content);
          } else if (parsed.error) {
            onError(parsed.error);
          } else if (parsed.input_tokens !== undefined) {
            onDone({ ...parsed, conversation_id: conversationId });
          }
        } catch {
          // Skip malformed lines
        }
      }
    }
  }
}

export const api = new ApiClient();

// Typed API functions

// Conversations
export const fetchConversations = (params?: {
  search?: string;
  archived?: boolean;
  pinned?: boolean;
  limit?: number;
}) =>
  api.get<{ conversations: any[]; count: number }>("/api/conversations", {
    ...(params?.search && { search: params.search }),
    ...(params?.archived !== undefined && { archived: String(params.archived) }),
    ...(params?.pinned !== undefined && { pinned: String(params.pinned) }),
    ...(params?.limit && { limit: String(params.limit) }),
  });

export const fetchConversation = (id: string) =>
  api.get<{ conversation: any; messages: any[] }>(`/api/conversations/${id}`);

export const createConversation = (data: { title?: string }) =>
  api.post("/api/conversations", data);

export const updateConversation = (
  id: string,
  data: { title?: string; pinned?: boolean; archived?: boolean },
) => api.patch(`/api/conversations/${id}`, data);

export const deleteConversation = (id: string) =>
  api.delete(`/api/conversations/${id}`);

export const deleteAllConversations = () =>
  api.delete("/api/conversations");

export const exportConversation = (id: string) =>
  api.post<{ markdown: string; title: string }>(
    `/api/conversations/${id}/export`,
  );

// System Prompts
export const fetchSystemPrompts = () =>
  api.get<{ prompts: any[] }>("/api/system-prompts");

export const createSystemPrompt = (data: {
  name: string;
  prompt: string;
  is_default?: boolean;
}) => api.post("/api/system-prompts", data);

export const updateSystemPrompt = (
  id: string,
  data: { name?: string; prompt?: string; is_default?: boolean },
) => api.patch(`/api/system-prompts/${id}`, data);

export const deleteSystemPrompt = (id: string) =>
  api.delete(`/api/system-prompts/${id}`);

// Providers
export const fetchSupportedProviders = () =>
  api.get<{ providers: any[] }>("/api/providers/supported");

export const fetchProviderConfigs = () =>
  api.get<{ configs: any[] }>("/api/providers/configs");

export const createProviderConfig = (data: Record<string, unknown>) =>
  api.post("/api/providers/configs", data);

export const updateProviderConfig = (
  id: string,
  data: Record<string, unknown>,
) => api.patch(`/api/providers/configs/${id}`, data);

export const deleteProviderConfig = (id: string) =>
  api.delete(`/api/providers/configs/${id}`);

// Logs
export const fetchCostLogs = (params?: Record<string, string>) =>
  api.get<{ logs: any[]; count: number }>("/api/logs/costs", params);

export const fetchUsageSummary = () =>
  api.get<Record<string, any>>("/api/logs/summary");

export const fetchDailyCosts = (days?: number) =>
  api.get<{ daily: any[] }>("/api/logs/daily", days ? { days: String(days) } : undefined);

export const fetchModelUsage = () =>
  api.get<{ models: any[] }>("/api/logs/models");

// Settings
export const fetchSettings = () =>
  api.get<Record<string, any>>("/api/settings");

export const updateSettings = (data: Record<string, unknown>) =>
  api.patch("/api/settings", data);

// Health
export const checkHealth = () =>
  api.get<HealthStatus>("/health");

// Auth
export const login = (email: string, password: string) =>
  api.post<AuthSession>("/api/auth/login", { email, password });

export const signup = (email: string, password: string) =>
  api.post<AuthSession>("/api/auth/signup", { email, password });

export const getGoogleOAuthUrl = (redirectTo?: string) =>
  api.post<{ url: string }>("/api/auth/google", {
    redirect_to: redirectTo || "http://localhost:1420/auth/callback",
  });

export const refreshToken = (refreshToken: string) =>
  api.post<AuthSession>("/api/auth/refresh", { refresh_token: refreshToken });

export const logout = () =>
  api.post<{ status: string }>("/api/auth/logout");

// Provider verification
export const verifyProvider = (providerKey: string, apiKey: string, model: string) =>
  api.post<{ valid: boolean; latency_ms: number; status_code?: number; error?: string }>(
    "/api/providers/verify",
    { provider_key: providerKey, api_key: apiKey, model },
  );

// Sync
export const testSyncConnection = (supabaseUrl: string, supabaseAnonKey: string) =>
  api.post<SyncTestResult>("/api/sync/test-connection", {
    supabase_url: supabaseUrl,
    supabase_anon_key: supabaseAnonKey,
  });

export const triggerSync = () =>
  api.post<SyncTriggerResult>("/api/sync/trigger");

export const getSyncStatus = () =>
  api.get<SyncState>("/api/sync/status");

export const startSync = () =>
  api.post<{ status: string; message: string }>("/api/sync/start");

export const stopSync = () =>
  api.post<{ status: string; message: string }>("/api/sync/stop");

// Traces — LangSmith-style observability
export const fetchTraces = (params?: {
  conversation_id?: string;
  status?: string;
  name?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
  offset?: number;
}) =>
  api.get<{ traces: any[]; count: number }>("/api/traces", {
    ...(params?.conversation_id && { conversation_id: params.conversation_id }),
    ...(params?.status && { status: params.status }),
    ...(params?.name && { name: params.name }),
    ...(params?.from_date && { from_date: params.from_date }),
    ...(params?.to_date && { to_date: params.to_date }),
    ...(params?.limit && { limit: String(params.limit) }),
    ...(params?.offset && { offset: String(params.offset) }),
  });

export const fetchTraceDetail = (traceId: string) =>
  api.get<any>(`/api/traces/${traceId}`);

export const fetchTraceSummary = (period?: string) =>
  api.get<any>("/api/traces/summary", period ? { period } : undefined);

export const fetchLatencyPercentiles = (period?: string) =>
  api.get<any>("/api/traces/latency", period ? { period } : undefined);

export const fetchTraceTimeline = (period?: string) =>
  api.get<{ timeline: any[] }>("/api/traces/timeline", period ? { period } : undefined);

export const fetchModelBreakdown = (period?: string) =>
  api.get<{ models: any[] }>("/api/traces/models", period ? { period } : undefined);

export const submitTraceFeedback = (
  traceId: string,
  data: { score?: number; value?: string; comment?: string; correction?: string },
) => api.post<any>(`/api/traces/${traceId}/feedback`, data);

export const fetchTraceFeedback = (traceId: string) =>
  api.get<{ feedback: any[]; count: number }>(`/api/traces/${traceId}/feedback`);

// Profile
export const fetchProfile = () =>
  api.get<Record<string, any>>("/api/profile");

export const updateProfile = (data: {
  full_name?: string;
  email?: string;
  bio?: string;
  company?: string;
  job_title?: string;
  phone?: string;
  location?: string;
  website?: string;
  avatar_url?: string;
}) => api.patch<Record<string, any>>("/api/profile", data);

export const uploadAvatar = (avatarBase64: string) =>
  api.post<{ status: string; avatar_base64: string }>("/api/profile/avatar", {
    avatar_base64: avatarBase64,
  });
