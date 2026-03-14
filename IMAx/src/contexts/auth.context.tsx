import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  login as apiLogin,
  signup as apiSignup,
  refreshToken as apiRefresh,
  logout as apiLogout,
} from "@/lib/api";
import type { AuthSession } from "@/types/sync";

const AUTH_STORAGE_KEY = "imax_auth_session";

const toIsoExpiresAt = (value: unknown): string => {
  if (typeof value === "number") {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return "";
};

const normalizeSession = (session: AuthSession | null): AuthSession | null => {
  if (!session) return null;
  return {
    ...session,
    expiresAt: toIsoExpiresAt(session.expiresAt),
    avatarUrl: session.avatarUrl || "",
    fullName: session.fullName || "",
  };
};

interface AuthContextType {
  session: AuthSession | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<AuthSession>;
  signup: (email: string, password: string) => Promise<AuthSession>;
  refresh: (token?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  updateSession: (updates: Partial<AuthSession>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true); // true initially while restoring
  const [error, setError] = useState<string | null>(null);

  const persistSession = useCallback((s: AuthSession | null) => {
    const normalized = normalizeSession(s);
    if (normalized) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalized));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setSession(normalized);
  }, []);

  // Restore session from localStorage on mount
  useEffect(() => {
    const restore = async () => {
      try {
        const stored = localStorage.getItem(AUTH_STORAGE_KEY);
        if (stored) {
          const parsed = normalizeSession(JSON.parse(stored) as AuthSession);
          if (!parsed) {
            localStorage.removeItem(AUTH_STORAGE_KEY);
            return;
          }
          if (parsed.expiresAt && new Date(parsed.expiresAt) > new Date()) {
            // Token still valid
            setSession(parsed);
          } else if (parsed.refreshToken) {
            // Token expired — attempt silent refresh
            try {
              const result = normalizeSession(await apiRefresh(parsed.refreshToken));
              persistSession(result);
            } catch {
              // Refresh failed (likely offline) — use cached session for offline access.
              // Backend auth middleware supports grace mode for expired tokens (R14).
              setSession(parsed);
            }
          } else if (parsed.userId) {
            // No refresh token but has cached userId — allow offline access
            setSession(parsed);
          } else {
            localStorage.removeItem(AUTH_STORAGE_KEY);
          }
        }
      } catch {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } finally {
        setLoading(false);
      }
    };
    restore();
  }, [persistSession]);

  // Attempt silent token refresh when connectivity returns
  useEffect(() => {
    const handleOnline = async () => {
      if (
        session?.refreshToken &&
        session?.expiresAt &&
        new Date(session.expiresAt) <= new Date()
      ) {
        try {
          const result = normalizeSession(await apiRefresh(session.refreshToken));
          persistSession(result);
        } catch {
          // Refresh still failing — keep cached session
        }
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [session, persistSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = normalizeSession(await apiLogin(email, password));
        persistSession(result);
        return result as AuthSession;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Login failed";
        setError(msg);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [persistSession],
  );

  const signup = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = normalizeSession(await apiSignup(email, password));
        persistSession(result);
        return result as AuthSession;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Signup failed";
        setError(msg);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [persistSession],
  );

  const refresh = useCallback(
    async (token?: string) => {
      const rt = token || session?.refreshToken;
      if (!rt) return;
      setLoading(true);
      try {
        const result = normalizeSession(await apiRefresh(rt));
        // Merge: preserve avatarUrl/fullName from existing session if not returned
        const merged: AuthSession = {
          ...(result as AuthSession),
          avatarUrl: result?.avatarUrl || session?.avatarUrl || "",
          fullName: result?.fullName || session?.fullName || "",
        };
        persistSession(merged);
      } catch {
        persistSession(null);
      } finally {
        setLoading(false);
      }
    },
    [session?.refreshToken, session?.avatarUrl, session?.fullName, persistSession],
  );

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await apiLogout();
    } catch {
      // Ignore server errors on logout
    } finally {
      persistSession(null);
      setLoading(false);
    }
  }, [persistSession]);

  const updateSession = useCallback(
    (updates: Partial<AuthSession>) => {
      if (!session) return;
      persistSession({ ...session, ...updates });
    },
    [session, persistSession],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: !!session,
        loading,
        error,
        login,
        signup,
        refresh,
        logout,
        clearError: () => setError(null),
        updateSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuthContext must be used within <AuthProvider>");
  }
  return ctx;
};
