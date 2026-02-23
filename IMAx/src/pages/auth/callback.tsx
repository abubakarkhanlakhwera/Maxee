import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components";
import { Loader2 } from "lucide-react";

/**
 * Handles the redirect back from Supabase Google OAuth.
 * The URL will contain hash fragments like #access_token=...&refresh_token=...
 */
const AuthCallback = () => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.substring(1); // remove #
    const params = new URLSearchParams(hash);

    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const expiresIn = params.get("expires_in");

    if (accessToken && refreshToken) {
      // Calculate expiry
      const expiresAt = new Date(
        Date.now() + (parseInt(expiresIn || "3600") * 1000)
      ).toISOString();

      // We need to extract user info from the JWT (access token)
      // The JWT payload contains sub (userId) and email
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

        // Navigate to dashboard
        navigate("/dashboard", { replace: true });
        // Force a full reload so auth context picks up the new session
        window.location.reload();
      } catch {
        setError("Failed to parse authentication response.");
      }
    } else {
      const errorDesc = params.get("error_description") || params.get("error");
      setError(errorDesc || "Authentication failed. No token received.");
    }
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
