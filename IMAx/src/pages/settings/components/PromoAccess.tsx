import { useEffect, useState } from "react";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";

import { Button, Header, Input, Label } from "@/components";
import {
  fetchPromoStatus,
  redeemPromoCode,
  type PromoStatus,
} from "@/lib/api";

const formatRedeemedAt = (value: string | null): string => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString();
};

const formatApiError = (error: unknown, fallback: string): string => {
  if (error instanceof Error) {
    if (/failed to fetch/i.test(error.message)) {
      return "Cannot reach the local backend. Make sure the maxee backend is running on port 8000, then try again.";
    }
    const match = error.message.match(/API error \d+:\s*(.*)$/i);
    return (match?.[1] || error.message).trim();
  }
  return fallback;
};

export const PromoAccess = () => {
  const [status, setStatus] = useState<PromoStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const loadStatus = async () => {
      try {
        const data = await fetchPromoStatus();
        setStatus(data);
        setMessage(data.message || "");
      } catch {
        setMessage("Unable to load promo status right now.");
      } finally {
        setLoading(false);
      }
    };

    loadStatus();
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = promoCode.trim();
    if (!trimmed) {
      setMessage("Enter a promo code to redeem.");
      return;
    }

    setSubmitting(true);
    setMessage("");
    try {
      const result = await redeemPromoCode(trimmed);
      setStatus({
        redeemed: Boolean(result.hasAccess ?? result.success),
        hasAccess: Boolean(result.hasAccess ?? result.success),
        featureKey: result.featureKey,
        promoCode: result.promoCode,
        redeemedAt: result.redeemedAt,
        expiresAt: result.expiresAt,
        message: result.message,
      });
      setMessage(result.message || "");
      if (result.success) {
        setPromoCode("");
      }
    } catch (error) {
      setMessage(formatApiError(error, "Unable to redeem promo code right now."));
    } finally {
      setSubmitting(false);
    }
  };

  const hasRedeemed = Boolean(status?.hasAccess ?? status?.redeemed);
  const redeemedLabel = status?.promoCode || "";
  const redeemedAt = formatRedeemedAt(status?.redeemedAt ?? null);

  return (
    <div className="space-y-4">
      <Header
        title="Analytics Access"
        description="Redeem a user-bound code to unlock cost analytics and traces"
        isMainTitle
      />

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading analytics access...
        </div>
      ) : (
        <div
          className={`flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm ${
            hasRedeemed
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
              : "border-border/50 bg-muted/40 text-muted-foreground"
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {hasRedeemed ? (
              <ShieldCheck className="size-4" />
            ) : (
              <KeyRound className="size-4" />
            )}
            <span>{hasRedeemed ? "Analytics access active" : "No analytics code redeemed"}</span>
          </div>
          {hasRedeemed ? (
            <span className="text-xs text-muted-foreground">
              {redeemedLabel ? `Code ${redeemedLabel}` : ""}
              {redeemedLabel && redeemedAt ? " • " : ""}
              {redeemedAt ? `Redeemed ${redeemedAt}` : ""}
            </span>
          ) : (
            <span className="text-xs">Redeem a code below to activate analytics.</span>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="promo-code" className="text-sm">
            Analytics code
          </Label>
          <Input
            id="promo-code"
            name="promoCode"
            value={promoCode}
            onChange={(event) => setPromoCode(event.target.value)}
            placeholder="ANALYTICS2026"
            maxLength={64}
          />
        </div>
        <Button type="submit" disabled={submitting} className="sm:min-w-[140px]">
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Redeeming...
            </>
          ) : (
            "Redeem code"
          )}
        </Button>
      </form>

      {message ? (
        <p
          className={`text-xs ${hasRedeemed ? "text-emerald-500" : "text-amber-500"}`}
          role="status"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
};
