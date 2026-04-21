import { STORAGE_KEYS } from "@/config/constants";

type OnboardingState = {
  completed?: boolean;
  completedAt?: string;
  userId?: string;
  termsAccepted?: boolean;
  termsAcceptedAt?: string;
};

function readOnboardingState(): OnboardingState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ONBOARDING);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as OnboardingState;
  } catch {
    return null;
  }
}

export function isOnboardingComplete(userId?: string): boolean {
  const state = readOnboardingState();
  if (!state?.completed || !state?.termsAccepted) return false;

  // If onboarding is bound to a specific user, require a match.
  if (state.userId && userId && state.userId !== userId) return false;
  return true;
}

export function completeOnboarding(userId?: string, termsAccepted = true): void {
  const state: OnboardingState = {
    completed: true,
    completedAt: new Date().toISOString(),
    termsAccepted,
    termsAcceptedAt: termsAccepted ? new Date().toISOString() : undefined,
  };

  if (userId) state.userId = userId;

  try {
    localStorage.setItem(STORAGE_KEYS.ONBOARDING, JSON.stringify(state));
  } catch {
    // Ignore storage write failures.
  }
}
