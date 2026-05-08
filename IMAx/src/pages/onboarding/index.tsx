import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card } from "@/components";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuthContext } from "@/contexts";
import { EXTERNAL_LINKS, openExternalLink } from "@/config";
import { completeOnboarding } from "@/lib/onboarding";
import { pushSettingsToBackend } from "@/lib/storage/settings-sync";
import {
  Loader2, Sparkles, Key, Mic, CheckCircle2, ArrowRight, ArrowLeft,
} from "lucide-react";
import onboarding1 from "@/assets/onboarding-1.png";
import onboarding2 from "@/assets/onboarding-2.png";
import onboarding3 from "@/assets/onboarding-3.png";
import onboarding4 from "@/assets/onboarding-4.png";

const stepImages = [onboarding1, onboarding2, onboarding3, onboarding4];

const STEPS = [
  { label: "Welcome", icon: Sparkles },
  { label: "API Keys", icon: Key },
  { label: "Permissions", icon: Mic },
  { label: "Get Started", icon: CheckCircle2 },
];

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { session } = useAuthContext();
  const [step, setStep] = useState(0);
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

  const firstName = session?.fullName?.split(" ")[0] || "there";

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background px-4">
      {/* Ambient gradient */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute w-[600px] h-[600px] rounded-full bg-[#8fc6f2]/5 blur-[120px] -top-48 -right-48" />
        <div className="absolute w-[400px] h-[400px] rounded-full bg-[#11d5bf]/4 blur-[100px] bottom-0 -left-32" />
      </div>

      <Card className="relative w-full max-w-2xl p-8 md:p-10 shadow-lg overflow-hidden">
        {/* Progress bar */}
        <div className="flex items-center gap-2 mb-10">
          {STEPS.map((s, i) => (
            <div key={s.label} className="flex items-center flex-1 gap-2">
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold transition-all duration-300 ${
                  i <= step
                    ? "bg-[#8fc6f2] text-[#0a0f1a]"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {i < step ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <s.icon className="w-3.5 h-3.5" />
                )}
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-[2px] rounded-full transition-colors duration-300 ${
                    i < step ? "bg-[#8fc6f2]" : "bg-muted"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        <div className="min-h-[260px]">
          {/* Step 0: Welcome */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 mb-2">
                <div className="flex size-10 items-center justify-center rounded-xl bg-white/5 border border-white/10 p-1">
                  <BrandLogo className="size-full" />
                </div>
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight">
                    Welcome to maxee, {firstName}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Let&apos;s get you set up in under a minute.
                  </p>
                </div>
              </div>

              {/* Step illustration */}
              <div className="flex justify-center">
                <img src={stepImages[0]} alt="Welcome" className="w-24 h-24 opacity-80" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
                {[
                  { icon: "⚡", label: "45ms overlay response" },
                  { icon: "🔑", label: "Bring your own API keys" },
                  { icon: "📊", label: "Full cost transparency" },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="rounded-xl border border-border/50 bg-muted/30 p-4 text-center"
                  >
                    <span className="text-2xl mb-2 block">{f.icon}</span>
                    <span className="text-xs text-muted-foreground">{f.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 1: API Keys */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <img src={stepImages[1]} alt="API Keys" className="w-16 h-16 opacity-80" />
                <div>
                  <h2 className="text-xl font-semibold tracking-tight mb-1">
                    Connect your AI providers
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    maxee uses your own API keys — you stay in control of costs and vendor relationships.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {[
                  { name: "OpenAI", desc: "GPT-4o, GPT-4o-mini" },
                  { name: "Anthropic", desc: "Claude Sonnet, Haiku" },
                  { name: "Google", desc: "Gemini Pro, Flash" },
                  { name: "Groq", desc: "Llama, Mixtral" },
                ].map((provider) => (
                  <div key={provider.name} className="flex items-center gap-3 rounded-xl border border-border/50 bg-muted/20 p-3">
                    <Key className="h-4 w-4 text-[#8fc6f2] flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{provider.name}</p>
                      <p className="text-xs text-muted-foreground">{provider.desc}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">Configure in Settings →</span>
                  </div>
                ))}
              </div>

              <p className="text-xs text-muted-foreground">
                You can add API keys anytime from Settings → API Keys. Skip this for now if you prefer.
              </p>
            </div>
          )}

          {/* Step 2: Permissions */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold tracking-tight mb-2">
                  Permissions for best experience
                </h2>
                <p className="text-sm text-muted-foreground">
                  maxee works best with microphone and screen capture access.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    icon: Mic,
                    title: "Microphone access",
                    desc: "Required for voice transcription and real-time guidance.",
                    required: true,
                  },
                  {
                    icon: () => (
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    ),
                    title: "Screen capture",
                    desc: "Optional — enables screenshot context for richer AI responses.",
                    required: false,
                  },
                ].map((perm) => (
                  <div key={perm.title} className="flex items-start gap-3 rounded-xl border border-border/50 bg-muted/20 p-4">
                    <div className="flex-shrink-0 mt-0.5 text-[#11d5bf]">
                      <perm.icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">
                        {perm.title}
                        {perm.required && <span className="ml-1 text-xs text-[#8fc6f2]">(required)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">{perm.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-muted-foreground">
                Permissions are granted by your OS when you first use these features. No data leaves your device without your API key.
              </p>
            </div>
          )}

          {/* Step 3: Get Started */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold tracking-tight mb-2">
                  You&apos;re all set!
                </h2>
                <p className="text-sm text-muted-foreground">
                  Accept the terms below to launch your dashboard.
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300/80">
                This app is provided for study and educational purposes only, and it is currently in beta.
              </div>

              <label className="flex items-start gap-3 text-sm text-muted-foreground cursor-pointer group">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[#8fc6f2]"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  disabled={submitting}
                />
                <span className="group-hover:text-foreground transition-colors">
                  I agree to the{" "}
                  <button
                    type="button"
                    className="font-medium underline underline-offset-2 hover:text-foreground"
                    onClick={(event) => {
                      event.preventDefault();
                      void openExternalLink(EXTERNAL_LINKS.terms);
                    }}
                  >
                    Terms and Conditions
                  </button>{" "}
                  and{" "}
                  <button
                    type="button"
                    className="font-medium underline underline-offset-2 hover:text-foreground"
                    onClick={(event) => {
                      event.preventDefault();
                      void openExternalLink(EXTERNAL_LINKS.privacy);
                    }}
                  >
                    Privacy Policy
                  </button>
                  , and understand this app is for study purposes and in beta.
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Navigation buttons */}
        <div className="flex justify-between items-center mt-8 pt-6 border-t border-border/50">
          {step > 0 ? (
            <Button
              variant="ghost"
              onClick={() => setStep(step - 1)}
              className="gap-1 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          ) : (
            <div />
          )}

          {step < STEPS.length - 1 ? (
            <Button
              onClick={() => setStep(step + 1)}
              className="gap-1 min-w-32 cursor-pointer"
            >
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleContinue}
              disabled={submitting || !termsAccepted}
              className="min-w-40 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Finishing...
                </>
              ) : (
                <>
                  Launch Dashboard <ArrowRight className="ml-1 h-4 w-4" />
                </>
              )}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};

export default OnboardingPage;
