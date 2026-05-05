"use client";

import { useActionState } from "react";
import { Download, KeyRound, Loader2, ShieldCheck } from "lucide-react";

import {
  initialPromoFormState,
  submitPromoCodeAction,
} from "@/app/download/actions";

type PromoGateProps = {
  initiallyUnlocked: boolean;
  requiredNotice?: string | null;
};

export default function PromoGate({
  initiallyUnlocked,
  requiredNotice,
}: PromoGateProps) {
  const [state, formAction, isPending] = useActionState(
    submitPromoCodeAction,
    initialPromoFormState,
  );

  const unlocked = initiallyUnlocked || state.success;
  const message =
    state.message ||
    (unlocked
      ? "Promo access verified for this device."
      : (requiredNotice ?? ""));

  return (
    <div className="subtle-card mt-8 p-5 sm:p-6">
      {unlocked ? (
        <div className="flex flex-col gap-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-sm font-semibold text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Promo access unlocked
          </div>

          <a
            href="/api/download"
            className="primary-button orange-button w-fit"
          >
            <Download className="h-5 w-5" />
            Download for Windows
          </a>
        </div>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <label htmlFor="promoCode" className="text-sm font-semibold text-neutral-800">
            Enter your promo access code to unlock download.
          </label>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                id="promoCode"
                name="promoCode"
                type="text"
                required
                autoComplete="off"
                maxLength={64}
                className="w-full rounded-xl border border-neutral-200 bg-white py-2.5 pl-9 pr-3 text-sm text-neutral-950 outline-none transition-colors placeholder:text-neutral-400 focus:border-[#8fc6f2] focus:ring-2 focus:ring-[#8fc6f2]/20"
                placeholder="EXAMPLE2026"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="primary-button rounded-xl disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isPending ? "Checking code" : "Unlock download"}
            </button>
          </div>
        </form>
      )}

      {message ? (
        <p
          className={`mt-4 text-sm ${
            unlocked ? "text-emerald-700" : "text-amber-700"
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
