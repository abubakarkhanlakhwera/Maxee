import { useState, useEffect, useRef, useCallback } from "react";
import { Card, Button, Input, Label } from "@/components";
import { useAuthContext } from "@/contexts";
import { getSupabaseAuthClient } from "@/lib/supabase";
import { Loader2, Mail, Lock, Chrome } from "lucide-react";

const DESKTOP_AUTH_REDIRECT_URL = "imax://auth/callback";
const SUPABASE_PKCE_VERIFIER_KEY = "imax_supabase_auth-code-verifier";

const isTauri = () => "__TAURI_INTERNALS__" in window;

const clearStaleDesktopPkceState = () => {
  try {
    localStorage.removeItem(SUPABASE_PKCE_VERIFIER_KEY);
  } catch {
    // Storage may be unavailable in hardened webview contexts.
  }
};

const AuthPage = () => {
  const { login, signup, loading, error, clearError } = useAuthContext();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exchangeCodeRef = useRef<string | null>(null);
  const desktopAuthCompletedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const persistSupabaseSession = useCallback((session: {
    user: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    };
    access_token: string;
    refresh_token: string;
    expires_at?: number | null;
  }) => {
    const metadata = session.user.user_metadata || {};
    const authSession = {
      userId: session.user.id,
      email: session.user.email || "",
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: new Date((session.expires_at ?? 0) * 1000).toISOString(),
      avatarUrl: String(metadata.avatar_url || metadata.picture || ""),
      fullName: String(metadata.full_name || metadata.name || ""),
    };
    localStorage.setItem("imax_auth_session", JSON.stringify(authSession));
  }, []);

  const completeDesktopGoogleAuth = useCallback(
    async (deepLinkUrl: string) => {
      let callbackUrl: URL;
      try {
        callbackUrl = new URL(deepLinkUrl);
      } catch {
        return;
      }

      if (callbackUrl.protocol !== "imax:" || callbackUrl.hostname !== "auth") {
        return;
      }

      if (desktopAuthCompletedRef.current) return;

      const errorParam =
        callbackUrl.searchParams.get("error_description") ||
        callbackUrl.searchParams.get("error");
      if (errorParam) {
        exchangeCodeRef.current = null;
        setGoogleLoading(false);
        setLocalError(errorParam);
        return;
      }

      const code = callbackUrl.searchParams.get("code");
      if (!code) return;
      if (exchangeCodeRef.current === code) return;
      exchangeCodeRef.current = code;
      setGoogleLoading(true);
      setLocalError(null);

      const supabase = await getSupabaseAuthClient();
      if (!supabase) {
        exchangeCodeRef.current = null;
        setGoogleLoading(false);
        setLocalError("Supabase is not configured for Google sign-in.");
        return;
      }

      const { data, error: exchangeErr } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeErr || !data.session) {
        exchangeCodeRef.current = null;
        setGoogleLoading(false);
        const message = exchangeErr?.message || "Google sign-in code exchange failed.";
        setLocalError(
          message.toLowerCase().includes("code verifier")
            ? "Google sign-in session expired before maxee received the callback. Please try again."
            : message,
        );
        return;
      }

      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      desktopAuthCompletedRef.current = true;
      persistSupabaseSession(data.session);
      setGoogleLoading(false);
      window.location.replace("/dashboard");
    },
    [persistSupabaseSession],
  );

  useEffect(() => {
    if (!isTauri()) return;

    let unlisten: (() => void) | null = null;

    const setupDeepLinkListener = async () => {
      try {
        const [{ listen }, { invoke }] = await Promise.all([
          import("@tauri-apps/api/event"),
          import("@tauri-apps/api/core"),
        ]);

        unlisten = await listen<string[]>("deep-link-received", (event) => {
          for (const url of event.payload || []) {
            void completeDesktopGoogleAuth(url);
          }
        });

        const pending = await invoke<string[]>("consume_pending_deep_links");
        for (const url of pending || []) {
          void completeDesktopGoogleAuth(url);
        }
      } catch {
        // Deep-link support is desktop-only; sign-in start surfaces real failures.
      }
    };

    void setupDeepLinkListener();

    return () => {
      if (unlisten) unlisten();
    };
  }, [completeDesktopGoogleAuth]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!email.trim() || !password.trim()) {
      setLocalError("Email and password are required.");
      return;
    }

    if (mode === "signup") {
      if (password.length < 6) {
        setLocalError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
    }

    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await signup(email, password);
      }
    } catch {
      // Error state is handled by useAuth.
    }
  };

  const handleGoogleAuth = async () => {
    setLocalError(null);
    setGoogleLoading(true);
    exchangeCodeRef.current = null;
    desktopAuthCompletedRef.current = false;

    try {
      const supabase = await getSupabaseAuthClient();
      if (!supabase) {
        setLocalError("Supabase is not configured for Google sign-in.");
        setGoogleLoading(false);
        return;
      }

      if (isTauri()) {
        clearStaleDesktopPkceState();
        const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: DESKTOP_AUTH_REDIRECT_URL,
            skipBrowserRedirect: true,
          },
        });

        if (oauthErr || !data.url) {
          setLocalError(oauthErr?.message || "Failed to start Google sign-in.");
          setGoogleLoading(false);
          return;
        }

        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(data.url);

        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          setGoogleLoading(false);
          setLocalError("Google sign-in timed out. Please try again.");
        }, 5 * 60 * 1000);
        return;
      }

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/auth/callback",
          skipBrowserRedirect: false,
        },
      });
      if (oauthErr) {
        setLocalError(oauthErr.message);
        setGoogleLoading(false);
      }
    } catch {
      setGoogleLoading(false);
      setLocalError("Failed to start Google sign-in. Check backend connection.");
    }
  };

  const displayError = localError || error;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <div className="w-full max-w-md px-4">
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold tracking-tight">maxee</h1>
          <p className="mt-2 text-muted-foreground text-sm">
            Live meeting intelligence for Windows
          </p>
        </div>

        <Card className="p-6">
          <h2 className="text-xl font-semibold mb-6 text-center">
            {mode === "login" ? "Welcome back" : "Create an account"}
          </h2>

          <Button
            type="button"
            variant="outline"
            className="w-full mb-4 cursor-pointer"
            onClick={handleGoogleAuth}
            disabled={loading || googleLoading}
          >
            {googleLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Waiting for Google sign-in...
              </>
            ) : (
              <>
                <Chrome className="mr-2 h-4 w-4" />
                Continue with Google
              </>
            )}
          </Button>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">
                Or continue with email
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  placeholder="Password"
                  className="pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
              </div>
            </div>

            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="confirm-password"
                    type="password"
                    placeholder="Confirm password"
                    className="pl-9"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={loading}
                    autoComplete="new-password"
                  />
                </div>
              </div>
            )}

            {displayError && (
              <p className="text-sm text-destructive">{displayError}</p>
            )}

            <Button
              type="submit"
              className="w-full cursor-pointer"
              disabled={loading}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign In" : "Sign Up"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            {mode === "login" ? (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  className="text-primary underline cursor-pointer"
                  onClick={() => {
                    setMode("signup");
                    clearError();
                    setLocalError(null);
                  }}
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="text-primary underline cursor-pointer"
                  onClick={() => {
                    setMode("login");
                    clearError();
                    setLocalError(null);
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </Card>
      </div>
    </div>
  );
};

export default AuthPage;
