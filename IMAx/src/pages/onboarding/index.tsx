import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card } from "@/components";
import { useAuthContext } from "@/contexts";
import { completeOnboarding } from "@/lib/onboarding";
import { pushSettingsToBackend } from "@/lib/storage/settings-sync";
import { Loader2 } from "lucide-react";

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { session } = useAuthContext();
  const [submitting, setSubmitting] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const handleContinue = async () => {
    if (!termsAccepted) return;
    setSubmitting(true);
    completeOnboarding(session?.userId, true);

    try {
      await pushSettingsToBackend();
    } catch {
      // Keep onboarding completion locally even if sync is temporarily unavailable.
    } finally {
      navigate("/dashboard", { replace: true });
    }
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-xl p-6 md:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to maxee</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Complete this one-time onboarding before using your dashboard.
        </p>

        <div className="mt-6 space-y-3 text-sm">
          <p className="font-medium">Assets required to get started:</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>An AI provider API key (OpenAI, Anthropic, Gemini, or Groq)</li>
            <li>Microphone permission for voice/transcription features</li>
            <li>Screen capture permission if you plan to use screenshot context</li>
          </ul>
        </div>

        <div className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          This app is provided for study and educational purposes only, and it is currently in beta.
        </div>

        <div className="mt-8 flex justify-end">
          <label className="mr-auto flex items-start gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              disabled={submitting}
            />
            <span>
              I agree to the Terms and Conditions and understand this app is for study purposes and in beta.
            </span>
          </label>

          <Button
            onClick={handleContinue}
            disabled={submitting || !termsAccepted}
            className="min-w-36"
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Finishing...
              </>
            ) : (
              "Continue to dashboard"
            )}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default OnboardingPage;
