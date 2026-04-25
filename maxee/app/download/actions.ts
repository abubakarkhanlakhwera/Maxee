"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";

import {
  PROMO_ACCESS_COOKIE_NAME,
  PROMO_ACCESS_MAX_AGE_SECONDS,
} from "@/lib/admin-config";
import { logFlowEvent, normalizePromoCode, redeemPromoCode } from "@/lib/admin-data";
import { getOrCreateFlowSessionId } from "@/lib/flow-session";

export type PromoFormState = {
  success: boolean;
  message: string;
  promoCode: string | null;
};

export const initialPromoFormState: PromoFormState = {
  success: false,
  message: "",
  promoCode: null,
};

export async function submitPromoCodeAction(
  _prevState: PromoFormState,
  formData: FormData,
): Promise<PromoFormState> {
  const rawCode = String(formData.get("promoCode") ?? "");
  const normalizedCode = normalizePromoCode(rawCode);

  const flowSessionId = await getOrCreateFlowSessionId();
  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent");

  const correlationMetadata = {
    source: "download_gate",
    flow_session_id: flowSessionId, // Include for cross-app trace correlation
  };

  const result = await redeemPromoCode({
    code: rawCode,
    flowSessionId,
    path: "/download",
    userAgent,
    metadata: correlationMetadata,
  });

  if (!result.success) {
    await logFlowEvent({
      flowSessionId,
      eventName: "promo_rejected",
      path: "/download",
      promoCode: normalizedCode || null,
      metadata: correlationMetadata,
    });

    return {
      success: false,
      message: result.message,
      promoCode: null,
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(PROMO_ACCESS_COOKIE_NAME, "granted", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PROMO_ACCESS_MAX_AGE_SECONDS,
  });

  await logFlowEvent({
    flowSessionId,
    eventName: "promo_gate_unlocked",
    path: "/download",
    promoCode: result.promoCode,
    metadata: correlationMetadata,
  });

  revalidatePath("/download");

  return {
    success: true,
    message: result.message,
    promoCode: result.promoCode,
  };
}
