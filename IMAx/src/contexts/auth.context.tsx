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
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true); // true initially while restoring
  const [error, setError] = useState<string | null>(null);

  const persistSession = useCallback((s: AuthSession | null) => {
    if (s) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(s));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setSession(s);
  }, []);

  // Restore session from localStorage on mount
  useEffect(() => {
    const restore = async () => {
      try {
        const stored = localStorage.getItem(AUTH_STORAGE_KEY);
        if (stored) {
          const parsed: AuthSession = JSON.parse(stored);
          if (parsed.expiresAt && new Date(parsed.expiresAt) > new Date()) {
            setSession(parsed);
          } else if (parsed.refreshToken) {
            // Attempt silent refresh
            try {
              const result = await apiRefresh(parsed.refreshToken);
              persistSession(result);
            } catch {
              localStorage.removeItem(AUTH_STORAGE_KEY);
            }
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

  const login = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiLogin(email, password);
        persistSession(result);
        return result;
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
        const result = await apiSignup(email, password);
        persistSession(result);
        return result;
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
        const result = await apiRefresh(rt);
        persistSession(result);
      } catch {
        persistSession(null);
      } finally {
        setLoading(false);
      }
    },
    [session?.refreshToken, persistSession],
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
