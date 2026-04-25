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
    <div className="mt-8 rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-6">
      {unlocked ? (
        <div className="flex flex-col gap-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-500/10 px-4 py-1.5 text-sm font-medium text-emerald-200">
            <ShieldCheck className="h-4 w-4" />
            Promo access unlocked
          </div>

          <a
            href="/api/download"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#8fc6f2]/35 bg-linear-to-r from-[#223a52] to-[#2d4c6a] px-7 py-3 text-base font-semibold text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_36px_rgba(143,198,242,0.28)]"
          >
            <Download className="h-5 w-5" />
            Download for Windows
          </a>
        </div>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <label htmlFor="promoCode" className="text-sm text-zinc-300">
            Enter your promo access code to unlock download.
          </label>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="promoCode"
                name="promoCode"
                type="text"
                required
                autoComplete="off"
                maxLength={64}
                className="w-full rounded-xl border border-white/15 bg-[#050a11] py-2.5 pl-9 pr-3 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-[#8fc6f2]/55"
                placeholder="EXAMPLE2026"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8fc6f2]/35 bg-[#1d3348] px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-70"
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
            unlocked ? "text-emerald-200" : "text-amber-200"
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
