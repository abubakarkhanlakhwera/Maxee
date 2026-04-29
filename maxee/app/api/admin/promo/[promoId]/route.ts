import { NextResponse, type NextRequest } from "next/server";

import { authorizeAdminRequest } from "@/lib/admin-auth";
import { setPromoCodeActive } from "@/lib/admin-data";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ promoId: string }> },
) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { promoId } = await context.params;
  if (!promoId) {
    return NextResponse.json({ error: "Promo code id is required." }, { status: 400 });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  const isActive = typeof payload.isActive === "boolean" ? payload.isActive : null;
  if (isActive === null) {
    return NextResponse.json({ error: "isActive is required." }, { status: 400 });
  }

  try {
    await setPromoCodeActive(promoId, isActive);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update promo code status.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
