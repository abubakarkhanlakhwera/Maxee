import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const SESSION_STORAGE_KEY = "imax_sessions";

export type SessionStatus = "idle" | "in-progress";

export interface Session {
  id: string;
  startedAt: string;
  endedAt: string | null;
  durationMs: number;
  status: SessionStatus;
}

interface SessionContextType {
  currentSession: Session | null;
  status: SessionStatus;
  sessions: Session[];
  startSession: () => void;
  endSession: () => void;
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
    return raw ? JSON.parse(raw) : [];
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

  // Restore in-progress session on mount
  useEffect(() => {
    const stored = loadSessions();
    setSessions(stored);
    const active = stored.find((s) => s.status === "in-progress");
    if (active) {
      setCurrentSession(active);
    }
  }, []);

  // Elapsed timer
  useEffect(() => {
    if (!currentSession || currentSession.status !== "in-progress") {
      setElapsed(0);
      return;
    }

    const startTime = new Date(currentSession.startedAt).getTime();
    const tick = () => setElapsed(Date.now() - startTime);
    tick();

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [currentSession]);

  const startSession = useCallback(() => {
    const newSession: Session = {
      id: generateId(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      durationMs: 0,
      status: "in-progress",
    };
    setCurrentSession(newSession);
    const updated = [newSession, ...sessions];
    setSessions(updated);
    saveSessions(updated);
  }, [sessions]);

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

    const updated = sessions.map((s) =>
      s.id === currentSession.id ? ended : s
    );
    setSessions(updated);
    saveSessions(updated);
    setCurrentSession(null);
    setElapsed(0);
  }, [currentSession, sessions]);

  const clearSessions = useCallback(() => {
    setSessions([]);
    saveSessions([]);
    setCurrentSession(null);
    setElapsed(0);
  }, []);

  const status: SessionStatus = currentSession ? "in-progress" : "idle";

  return (
    <SessionContext.Provider
      value={{
        currentSession,
        status,
        sessions,
        startSession,
        endSession,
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
