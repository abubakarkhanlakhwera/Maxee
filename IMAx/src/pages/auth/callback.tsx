import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components";
import { Loader2 } from "lucide-react";
import { getSupabaseAuthClient } from "@/lib/supabase";

/**
 * Handles the redirect back from Supabase Google OAuth.
 * Supports both PKCE flow (?code=...) and implicit flow (#access_token=...).
 */
const AuthCallback = () => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleCallback = async () => {
      const supabase = await getSupabaseAuthClient();
      if (!supabase) {
        setError("Google OAuth is not configured for browser mode.");
        return;
      }

      // ── 1. Check for PKCE code in query params ──────────────────────
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const errorParam = url.searchParams.get("error_description") || url.searchParams.get("error");

      if (errorParam) {
        setError(errorParam);
        return;
      }

      if (code) {
        // Exchange the PKCE code for a session via Supabase JS SDK
        const { data, error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeErr || !data.session) {
          setError(exchangeErr?.message || "Code exchange failed.");
          return;
        }
        const s = data.session;
        const session = {
          userId: s.user.id,
          email: s.user.email || "",
          accessToken: s.access_token,
          refreshToken: s.refresh_token,
          expiresAt: new Date((s.expires_at ?? 0) * 1000).toISOString(),
          avatarUrl: s.user.user_metadata?.avatar_url || s.user.user_metadata?.picture || "",
          fullName: s.user.user_metadata?.full_name || s.user.user_metadata?.name || "",
        };
        localStorage.setItem("imax_auth_session", JSON.stringify(session));
        navigate("/dashboard", { replace: true });
        window.location.reload();
        return;
      }

      // ── 2. Fallback: check for implicit flow tokens in hash ────────
      const hash = window.location.hash.substring(1);
      const params = new URLSearchParams(hash);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const expiresIn = params.get("expires_in");

      if (accessToken && refreshToken) {
        const expiresAt = new Date(
          Date.now() + (parseInt(expiresIn || "3600") * 1000)
        ).toISOString();
        try {
          const payload = JSON.parse(atob(accessToken.split(".")[1]));
          const session = {
            userId: payload.sub,
            email: payload.email || "",
            accessToken,
            refreshToken,
            expiresAt,
          };
          localStorage.setItem("imax_auth_session", JSON.stringify(session));
          navigate("/dashboard", { replace: true });
          window.location.reload();
        } catch {
          setError("Failed to parse authentication response.");
        }
        return;
      }

      setError("Authentication failed. No token received.");
    };

    handleCallback();
  }, [navigate]);

  if (error) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <Card className="p-6 max-w-md">
          <h2 className="text-lg font-semibold text-destructive mb-2">Authentication Error</h2>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button
            className="mt-4 text-primary underline text-sm cursor-pointer"
            onClick={() => navigate("/auth", { replace: true })}
          >
            Back to login
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Completing sign-in…</span>
      </div>
    </div>
  );
};

export default AuthCallback;
