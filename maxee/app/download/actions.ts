"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { logFlowEvent, normalizePromoCode } from "@/lib/admin-data";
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

  await logFlowEvent({
    flowSessionId,
    eventName: "promo_rejected",
    path: "/download",
    promoCode: normalizedCode || null,
    metadata: {
      ...correlationMetadata,
      user_agent: userAgent,
      reason: "desktop_redeem_required",
    },
  });

  revalidatePath("/download");

  return {
    success: false,
    message: "Analytics codes are redeemed inside the signed-in desktop app.",
    promoCode: null,
  };
}
