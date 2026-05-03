import { useState, useEffect, useRef } from "react";
import { Card, Button, Input, Label } from "@/components";
import { useAuthContext } from "@/contexts";
import { supabase } from "@/lib/supabase";
import { getBackendUrl } from "@/config/constants";
import { Loader2, Mail, Lock, Chrome } from "lucide-react";

const AuthPage = () => {
  const { login, signup, loading, error, clearError } = useAuthContext();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Clean up polling on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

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
      // error state is handled by useAuth
    }
  };

  /** Detect if we're inside a Tauri webview */
  const isTauri = () => "__TAURI_INTERNALS__" in window;

  const handleGoogleAuth = async () => {
    setLocalError(null);
    setGoogleLoading(true);

    try {
      if (isTauri()) {
        // ── Tauri desktop: open OAuth in system browser, poll for result ──
        const backendUrl = getBackendUrl();
        const res = await fetch(`${backendUrl}/api/auth/google/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: "Failed to start OAuth" }));
          setLocalError(err.detail || "Failed to start Google sign-in");
          setGoogleLoading(false);
          return;
        }
        const { url, state } = await res.json();

        // Open OAuth URL in the system's default browser
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(url);

        // Poll the backend every 2 seconds for auth completion
        pollRef.current = setInterval(async () => {
          try {
            const pollRes = await fetch(
              `${backendUrl}/api/auth/google/poll?state=${encodeURIComponent(state)}`
            );
            if (!pollRes.ok) return;
            const data = await pollRes.json();
            if (data.status === "complete" && data.session) {
              // Auth completed — store session and reload
              if (pollRef.current) clearInterval(pollRef.current);
              pollRef.current = null;
              localStorage.setItem("imax_auth_session", JSON.stringify(data.session));
              setGoogleLoading(false);
              window.location.replace("/dashboard");
            }
          } catch {
            // Polling error — just keep trying
          }
        }, 2000);

        // Stop polling after 5 minutes (timeout)
        setTimeout(() => {
          if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
            setGoogleLoading(false);
            setLocalError("Google sign-in timed out. Please try again.");
          }
        }, 5 * 60 * 1000);
      } else {
        // ── Browser: use Supabase JS with in-page redirect ──
        if (!supabase) {
          setLocalError("Supabase is not configured for browser sign-in.");
          setGoogleLoading(false);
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
        // Page will redirect to Google
      }
    } catch (err) {
      setGoogleLoading(false);
      setLocalError("Failed to start Google sign-in. Check backend connection.");
    }
  };

  const displayError = localError || error;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <div className="w-full max-w-md px-4">
        {/* Logo / Header */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold tracking-tight">IMAx</h1>
          <p className="mt-2 text-muted-foreground text-sm">
            Free &amp; open-source AI assistant
          </p>
        </div>

        <Card className="p-6">
          <h2 className="text-xl font-semibold mb-6 text-center">
            {mode === "login" ? "Welcome back" : "Create an account"}
          </h2>

          {/* Google Sign-In */}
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
                Waiting for Google sign-in…
              </>
            ) : (
              <>
                <Chrome className="mr-2 h-4 w-4" />
                Continue with Google
              </>
            )}
          </Button>

          {/* Divider */}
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

          {/* Email / Password Form */}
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
                  placeholder="••••••••"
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
                    placeholder="••••••••"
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

          {/* Toggle mode */}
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
