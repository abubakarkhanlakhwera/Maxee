import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const SESSION_STORAGE_KEY = "imax_sessions";

export type SessionStatus = "idle" | "in-progress" | "paused";

export interface Session {
  id: string;
  startedAt: string;
  endedAt: string | null;
  durationMs: number;
  status: SessionStatus;
  /** The conversation ID linked to this session (for resuming) */
  conversationId: string | null;
  /** Human-readable title derived from the first message or default */
  title: string;
  /** Number of messages exchanged during this session */
  messageCount: number;
}

interface SessionContextType {
  currentSession: Session | null;
  status: SessionStatus;
  sessions: Session[];
  startSession: (conversationId?: string) => void;
  endSession: () => void;
  pauseSession: () => void;
  resumeSession: (sessionId: string) => Session | null;
  renameSession: (sessionId: string, title: string) => void;
  updateSessionMeta: (data: { conversationId?: string; title?: string; messageCount?: number }) => void;
  clearSessions: () => void;
  /** Elapsed time in ms for current session (updates every second) */
  elapsed: number;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

const generateId = () =>
  `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const loadSessions = (): Session[] => {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as any[];
    // Migrate old sessions that don't have the new fields
    return parsed.map((s) => ({
      ...s,
      conversationId: s.conversationId ?? null,
      title: s.title ?? "Interview Session",
      messageCount: s.messageCount ?? 0,
      status: s.status === "in-progress" || s.status === "paused" ? s.status : "idle",
    }));
  } catch {
    return [];
  }
};

const saveSessions = (sessions: Session[]) => {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
};

export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const [sessions, setSessions] = useState<Session[]>(loadSessions);
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // Restore in-progress / paused session on mount
  useEffect(() => {
    const stored = loadSessions();
    setSessions(stored);
    const active = stored.find((s) => s.status === "in-progress" || s.status === "paused");
    if (active) {
      setCurrentSession(active);
    }
  }, []);

  // Cross-window sync: listen for localStorage changes from other windows
  // (e.g. dashboard updates session → overlay picks it up)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_STORAGE_KEY) return;
      const stored = loadSessions();
      setSessions(stored);
      const active = stored.find((s) => s.status === "in-progress");
      const paused = stored.find((s) => s.status === "paused");
      setCurrentSession(active || paused || null);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  // Elapsed timer
  useEffect(() => {
    if (!currentSession || currentSession.status !== "in-progress") {
      if (!currentSession) setElapsed(0);
      return;
    }

    const startTime = new Date(currentSession.startedAt).getTime();
    // Account for accumulated duration from paused sessions
    const tick = () => {
      const now = Date.now();
      setElapsed(now - startTime);
    };
    tick();

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [currentSession]);

  const startSession = useCallback((conversationId?: string) => {
    const newSession: Session = {
      id: generateId(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      durationMs: 0,
      status: "in-progress",
      conversationId: conversationId ?? null,
      title: "Interview Session",
      messageCount: 0,
    };
    setCurrentSession(newSession);
    setSessions((prev) => {
      const updated = [newSession, ...prev];
      saveSessions(updated);
      return updated;
    });
  }, []);

  const endSession = useCallback(() => {
    if (!currentSession) return;
    const now = new Date();
    const durationMs =
      now.getTime() - new Date(currentSession.startedAt).getTime();
    const ended: Session = {
      ...currentSession,
      endedAt: now.toISOString(),
      durationMs,
      status: "idle",
    };

    setSessions((prev) => {
      const updated = prev.map((s) => (s.id === currentSession.id ? ended : s));
      saveSessions(updated);
      return updated;
    });
    setCurrentSession(null);
    setElapsed(0);
  }, [currentSession]);

  const pauseSession = useCallback(() => {
    if (!currentSession || currentSession.status !== "in-progress") return;
    const now = new Date();
    const durationMs =
      now.getTime() - new Date(currentSession.startedAt).getTime();
    const paused: Session = {
      ...currentSession,
      durationMs,
      status: "paused",
    };

    setSessions((prev) => {
      const updated = prev.map((s) => (s.id === currentSession.id ? paused : s));
      saveSessions(updated);
      return updated;
    });
    setCurrentSession(paused);
  }, [currentSession]);

  const resumeSession = useCallback((sessionId: string): Session | null => {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return null;

    // If there's already an active session, pause it first
    if (currentSession && currentSession.id !== sessionId) {
      const now = new Date();
      const durationMs =
        now.getTime() - new Date(currentSession.startedAt).getTime();
      const paused: Session = {
        ...currentSession,
        durationMs,
        status: "paused",
      };
      setSessions((prev) => {
        const updated = prev.map((s) => (s.id === currentSession.id ? paused : s));
        saveSessions(updated);
        return updated;
      });
    }

    const resumed: Session = {
      ...session,
      status: "in-progress",
      // Update startedAt so this session sorts to the top (most recent)
      startedAt: new Date().toISOString(),
      endedAt: null,
    };

    setSessions((prev) => {
      const updated = prev.map((s) => (s.id === sessionId ? resumed : s));
      saveSessions(updated);
      return updated;
    });
    setCurrentSession(resumed);
    return resumed;
  }, [sessions, currentSession]);

  /** Update metadata on the active session (title, conversationId, messageCount) */
  const updateSessionMeta = useCallback(
    (data: { conversationId?: string; title?: string; messageCount?: number }) => {
      if (!currentSession) return;
      const updated: Session = {
        ...currentSession,
        conversationId: data.conversationId ?? currentSession.conversationId,
        title: data.title ?? currentSession.title,
        messageCount: data.messageCount ?? currentSession.messageCount,
      };
      setCurrentSession(updated);
      setSessions((prev) => {
        const list = prev.map((s) => (s.id === updated.id ? updated : s));
        saveSessions(list);
        return list;
      });
    },
    [currentSession]
  );

  const clearSessions = useCallback(() => {
    setSessions([]);
    saveSessions([]);
    setCurrentSession(null);
    setElapsed(0);
  }, []);

  const renameSession = useCallback((sessionId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setSessions((prev) => {
      const updated = prev.map((s) =>
        s.id === sessionId ? { ...s, title: trimmed } : s
      );
      saveSessions(updated);
      return updated;
    });
    if (currentSession?.id === sessionId) {
      setCurrentSession((prev) => prev ? { ...prev, title: trimmed } : prev);
    }
  }, [currentSession]);

  const status: SessionStatus = currentSession?.status ?? "idle";

  return (
    <SessionContext.Provider
      value={{
        currentSession,
        status,
        sessions,
        startSession,
        endSession,
        pauseSession,
        resumeSession,
        renameSession,
        updateSessionMeta,
        clearSessions,
        elapsed,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within <SessionProvider>");
  }
  return ctx;
};
