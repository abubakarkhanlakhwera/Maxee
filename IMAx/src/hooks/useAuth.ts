import { useCallback, useEffect, useState } from "react";
import {
  login as apiLogin,
  signup as apiSignup,
  refreshToken as apiRefresh,
  logout as apiLogout,
} from "@/lib/api";
import type { AuthSession } from "@/types/sync";

const AUTH_STORAGE_KEY = "imax_auth_session";

export const useAuth = () => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore session from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      if (stored) {
        const parsed: AuthSession = JSON.parse(stored);
        // Check if token is expired
        if (parsed.expiresAt && new Date(parsed.expiresAt) > new Date()) {
          setSession(parsed);
        } else if (parsed.refreshToken) {
          // Attempt refresh
          refresh(parsed.refreshToken);
        } else {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        }
      }
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, []);

  const persistSession = useCallback((s: AuthSession | null) => {
    if (s) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(s));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setSession(s);
  }, []);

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
        return result;
      } catch {
        // Refresh failed — clear session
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

  return {
    session,
    isAuthenticated: !!session,
    loading,
    error,
    login,
    signup,
    refresh,
    logout,
    clearError: () => setError(null),
  };
};
