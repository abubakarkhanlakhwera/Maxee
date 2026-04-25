import { useState, useEffect, useRef } from "react";
import { Card, Button, Input, Label } from "@/components";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuthContext } from "@/contexts";
import { getBackendUrl } from "@/config/constants";
import { forgotPassword } from "@/lib/api";
import { Loader2, Mail, Lock, Chrome, ArrowLeft, CheckCircle2 } from "lucide-react";

/** Validate password strength. Returns error message or null if valid. */
const validatePassword = (password: string): string | null => {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(password)) return "Password must contain at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must contain at least one lowercase letter.";
  if (!/\d/.test(password)) return "Password must contain at least one number.";
  return null;
};

const AuthPage = () => {
  const { login, signup, loading, error, clearError } = useAuthContext();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const codeVerifierRef = useRef<string>("");
  const oauthFlowIdRef = useRef<string>("");

  const createOAuthFlowId = (): string => {
    try {
      const webCrypto = globalThis.crypto;
      if (webCrypto && typeof webCrypto.randomUUID === "function") {
        return webCrypto.randomUUID().replace(/-/g, "");
      }
      const bytes = new Uint8Array(16);
      if (webCrypto && typeof webCrypto.getRandomValues === "function") {
        webCrypto.getRandomValues(bytes);
      } else {
        throw new Error("Web Crypto unavailable");
      }
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
    }
  };

  // Clean up OAuth deep-link listener on unmount
  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearError();

    if (!email.trim() || !password.trim()) {
      setLocalError("Email and password are required.");
      return;
    }

    if (mode === "signup") {
      const pwdError = validatePassword(password);
      if (pwdError) {
        setLocalError(pwdError);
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
        const result = await signup(email, password);
        // If email confirmation is required (no accessToken in response)
        if (!(result as any).accessToken) {
          setSuccessMessage(
            (result as any).message || "Please check your email to confirm your account."
          );
        }
      }
    } catch {
      // error state is handled by useAuth
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);

    if (!email.trim()) {
      setLocalError("Please enter your email address.");
      return;
    }

    setForgotLoading(true);
    try {
      const result = await forgotPassword(email);
      setSuccessMessage(result.message || "If that email is registered, a reset link has been sent.");
    } catch {
      // Always show success to prevent email enumeration
      setSuccessMessage("If that email is registered, a reset link has been sent.");
    } finally {
      setForgotLoading(false);
    }
  };

  /** Detect if we're inside a Tauri webview (v1/v2/runtime fallbacks). */
  const isTauri = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    return Boolean(
      w.__TAURI_INTERNALS__ ||
      w.__TAURI__ ||
      window.location.protocol === "tauri:" ||
      window.location.hostname === "tauri.localhost" ||
      navigator.userAgent.includes("Tauri"),
    );
  };

  const handleGoogleAuth = async () => {
    setLocalError(null);
    setGoogleLoading(true);
    const backendUrl = getBackendUrl();

    if (!isTauri()) {
      setGoogleLoading(false);
      setLocalError("Google sign-in is desktop-only in this build. Open the Tauri app, not the browser.");
      return;
    }

    try {
      // ── Tauri desktop: RFC 8252 deep-link PKCE OAuth ──
      const flowId = createOAuthFlowId();
      oauthFlowIdRef.current = flowId;
      const res = await fetch(`${backendUrl}/api/auth/google/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flow_id: flowId,
          redirect_to: `imax://auth/callback`,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Failed to start OAuth" }));
        setLocalError(err.detail || "Failed to start Google sign-in");
        oauthFlowIdRef.current = "";
        setGoogleLoading(false);
        return;
      }
      const { url, codeVerifier, flowId: returnedFlowId } = await res.json();

      if (returnedFlowId && returnedFlowId !== flowId) {
        setLocalError("OAuth flow mismatch. Please try again.");
        oauthFlowIdRef.current = "";
        setGoogleLoading(false);
        return;
      }

      codeVerifierRef.current = codeVerifier ?? "";

      const tryCompleteFromDeepLink = async (deepLinkUrl: string): Promise<boolean> => {
        try {
          const parsed = new URL(deepLinkUrl);
          if (parsed.protocol !== "imax:" || parsed.hostname !== "auth" || parsed.pathname !== "/callback") {
            return false;
          }

          const expectedFlowId = oauthFlowIdRef.current;
          if (!expectedFlowId) return false;

          const code = parsed.searchParams.get("code");
          if (!code) return false;

          const exchangeRes = await fetch(`${backendUrl}/api/auth/google/exchange`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, code_verifier: codeVerifierRef.current }),
          });
          if (exchangeRes.ok) {
            const session = await exchangeRes.json();
            localStorage.setItem("imax_auth_session", JSON.stringify(session));
            oauthFlowIdRef.current = "";
            setGoogleLoading(false);
            window.location.replace("/dashboard");
            return true;
          }

          const errData = await exchangeRes.json().catch(() => ({}));
          setLocalError(errData.detail || "Authentication failed. Please try again.");
          oauthFlowIdRef.current = "";
          setGoogleLoading(false);
          return true;
        } catch {
          return false;
        }
      };

      // Listen before opening browser to avoid a race with fast redirects.
      const { listen } = await import("@tauri-apps/api/event");
      const unlisten = await listen<string[]>("deep-link-received", async (event) => {
        for (const deepLinkUrl of event.payload) {
          const completed = await tryCompleteFromDeepLink(deepLinkUrl);
          if (!completed) continue;
          unlisten();
          cleanupRef.current = null;
          return;
        }
      });
      cleanupRef.current = unlisten;

      // If app was launched from a deep link before listener registration,
      // consume pending startup URLs from Rust state.
      const { invoke } = await import("@tauri-apps/api/core");
      const pendingUrls = await invoke<string[]>("consume_pending_deep_links").catch(() => []);
      for (const pendingUrl of pendingUrls) {
        const completed = await tryCompleteFromDeepLink(pendingUrl);
        if (!completed) continue;
        unlisten();
        cleanupRef.current = null;
        return;
      }

      // Open OAuth URL in the system's default browser
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);

      // Timeout after 5 minutes
      setTimeout(() => {
        if (cleanupRef.current) {
          unlisten();
          cleanupRef.current = null;
          oauthFlowIdRef.current = "";
          setGoogleLoading(false);
          setLocalError("Google sign-in timed out. Please try again.");
        }
      }, 5 * 60 * 1000);
    } catch (err) {
      setGoogleLoading(false);
      const message = err instanceof Error ? err.message : String(err || "Unknown error");
      setLocalError(`Failed to start Google sign-in via ${backendUrl}. ${message}`);
    }
  };

  const displayError = localError || error;

  return (
    <div className="flex h-screen w-screen bg-background">
      {/* ── Brand Panel (left) ─────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[45%] relative overflow-hidden items-center justify-center"
        style={{
          background: "linear-gradient(135deg, #0d1320 0%, #0a1628 40%, #122035 100%)",
        }}
      >
        {/* Ambient gradient orbs */}
        <div className="absolute w-[500px] h-[500px] rounded-full bg-[#8fc6f2]/8 blur-[100px] -top-32 -left-32 pointer-events-none" />
        <div className="absolute w-[400px] h-[400px] rounded-full bg-[#11d5bf]/6 blur-[80px] bottom-10 right-0 pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center text-center max-w-sm px-8">
          <div className="flex items-center gap-2 mb-6">
            <div className="flex size-10 items-center justify-center rounded-xl bg-white/5 border border-white/10 p-1">
              <BrandLogo className="size-full" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-white">maxee</span>
          </div>

          <h2 className="text-xl font-semibold text-white/90 mb-3">
            Meeting intelligence, delivered live.
          </h2>
          <p className="text-sm text-white/50 leading-relaxed mb-10">
            Real-time strategic guidance during calls. Bring your own API key, track every dollar, and operate with complete context.
          </p>

          {/* Feature badges */}
          <div className="flex flex-col gap-3 w-full">
            {[
              { label: "45ms overlay response", color: "#8fc6f2" },
              { label: "BYOK — Your keys, your control", color: "#11d5bf" },
              { label: "Full cost transparency", color: "#f8d9a4" },
            ].map((badge) => (
              <div key={badge.label} className="flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/[0.06] px-4 py-3 text-left">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: badge.color }} />
                <span className="text-sm text-white/70">{badge.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom subtle line */}
        <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#8fc6f2]/20 to-transparent" />
      </div>

      {/* ── Form Panel (right) ─────────────────────────────── */}
      <div className="flex flex-1 items-center justify-center px-4">
        <div className="w-full max-w-md">
          {/* Mobile-only header */}
          <div className="lg:hidden mb-8 text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-white/5 border border-white/10 p-0.5">
                <BrandLogo className="size-full" />
              </div>
              <span className="text-xl font-bold tracking-tight">maxee</span>
            </div>
            <p className="text-muted-foreground text-sm">
              Meeting intelligence, delivered live.
            </p>
          </div>

        <Card className="p-6 lg:p-8 shadow-lg">
          <h2 className="text-xl font-semibold mb-6 text-center">
            {mode === "login"
              ? "Welcome back"
              : mode === "signup"
                ? "Create an account"
                : "Reset your password"}
          </h2>

          {/* Success message banner */}
          {successMessage && (
            <div className="mb-4 flex items-start gap-2 rounded-md bg-green-500/10 border border-green-500/20 p-3 text-sm text-green-600 dark:text-green-400">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Google Sign-In (not shown on forgot password) */}
          {mode !== "forgot" && (
            <>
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
            </>
          )}

          {/* Forgot Password Form */}
          {mode === "forgot" && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-sm text-muted-foreground mb-2">
                Enter your email and we&apos;ll send you a link to reset your password.
              </p>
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
                    disabled={forgotLoading}
                    autoComplete="email"
                  />
                </div>
              </div>

              {displayError && (
                <p className="text-sm text-destructive">{displayError}</p>
              )}

              <Button
                type="submit"
                className="w-full cursor-pointer"
                disabled={forgotLoading}
              >
                {forgotLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send Reset Link
              </Button>

              <button
                type="button"
                className="flex items-center gap-1 text-sm text-primary underline cursor-pointer mx-auto"
                onClick={() => {
                  setMode("login");
                  setLocalError(null);
                  setSuccessMessage(null);
                  clearError();
                }}
              >
                <ArrowLeft className="h-3 w-3" />
                Back to sign in
              </button>
            </form>
          )}

          {/* Email / Password Form */}
          {mode !== "forgot" && (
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

            {mode === "signup" && (
              <p className="text-xs text-muted-foreground">
                Min 8 characters with uppercase, lowercase, and a number.
              </p>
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
          )}

          {/* Forgot password link (login mode only) */}
          {mode === "login" && (
            <button
              type="button"
              className="mt-2 block w-full text-center text-xs text-muted-foreground hover:text-primary cursor-pointer"
              onClick={() => {
                setMode("forgot");
                setLocalError(null);
                setSuccessMessage(null);
                clearError();
              }}
            >
              Forgot your password?
            </button>
          )}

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
                    setSuccessMessage(null);
                  }}
                >
                  Sign up
                </button>
              </>
            ) : mode === "signup" ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="text-primary underline cursor-pointer"
                  onClick={() => {
                    setMode("login");
                    clearError();
                    setLocalError(null);
                    setSuccessMessage(null);
                  }}
                >
                  Sign in
                </button>
              </>
            ) : null}
          </p>
        </Card>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
