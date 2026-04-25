"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isAdminAccessValid } from "@/lib/admin-auth";
import { setPromoCodeActive, upsertPromoCode } from "@/lib/admin-data";

function asString(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function toQueryPath(
  access: string,
  params: Record<string, string | undefined>,
): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value) {
      query.set(key, value);
    }
  }

  const queryString = query.toString();
  return queryString ? `/admin/${access}?${queryString}` : `/admin/${access}`;
}

function requireAdminAccess(access: string): void {
  if (!isAdminAccessValid(access)) {
    throw new Error("Unauthorized admin access.");
  }
}

export async function savePromoCodeAction(formData: FormData): Promise<void> {
  const access = asString(formData.get("access"));
  requireAdminAccess(access);

  const code = asString(formData.get("code"));
  const description = asString(formData.get("description"));
  const maxRedemptionsRaw = asString(formData.get("maxRedemptions"));
  const expiresAt = asString(formData.get("expiresAt"));

  const maxRedemptions = maxRedemptionsRaw
    ? Number.parseInt(maxRedemptionsRaw, 10)
    : null;

  try {
    await upsertPromoCode({
      code,
      description,
      maxRedemptions:
        typeof maxRedemptions === "number" && Number.isFinite(maxRedemptions)
          ? maxRedemptions
          : null,
      expiresAt: expiresAt || null,
      isActive: true,
    });

    revalidatePath(`/admin/${access}`);
    redirect(toQueryPath(access, { notice: "promo_saved" }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save promo code.";
    redirect(toQueryPath(access, { error: message }));
  }
}

export async function togglePromoCodeAction(formData: FormData): Promise<void> {
  const access = asString(formData.get("access"));
  requireAdminAccess(access);

  const promoId = asString(formData.get("promoId"));
  const nextActiveState = asString(formData.get("nextActive")) === "true";

  if (!promoId) {
    redirect(toQueryPath(access, { error: "Promo code id is required." }));
  }

  try {
    await setPromoCodeActive(promoId, nextActiveState);
    revalidatePath(`/admin/${access}`);
    redirect(toQueryPath(access, { notice: "promo_updated" }));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update promo code status.";
    redirect(toQueryPath(access, { error: message }));
  }
}
