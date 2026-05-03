import { NextResponse, type NextRequest } from "next/server";

import { authorizeAdminRequest } from "@/lib/admin-auth";
import { upsertPromoCode } from "@/lib/admin-data";

export async function POST(request: NextRequest) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  const code = typeof payload.code === "string" ? payload.code : "";
  const description = typeof payload.description === "string" ? payload.description : undefined;
  const maxRedemptions =
    typeof payload.maxRedemptions === "number" ? payload.maxRedemptions : null;
  const expiresAt = typeof payload.expiresAt === "string" ? payload.expiresAt : null;
  const assignedUserId =
    typeof payload.assignedUserId === "string" ? payload.assignedUserId : null;
  const assignedEmail =
    typeof payload.assignedEmail === "string" ? payload.assignedEmail : null;
  const grantDurationDays =
    typeof payload.grantDurationDays === "number" ? payload.grantDurationDays : null;
  const grantExpiresAt =
    typeof payload.grantExpiresAt === "string" ? payload.grantExpiresAt : null;
  const isActive = typeof payload.isActive === "boolean" ? payload.isActive : true;

  try {
    await upsertPromoCode({
      code,
      description,
      maxRedemptions,
      expiresAt,
      assignedUserId,
      assignedEmail,
      grantDurationDays,
      grantExpiresAt,
      isActive,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save promo code.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
