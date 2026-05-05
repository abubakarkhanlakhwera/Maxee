import { NextResponse, type NextRequest } from "next/server";

import { authorizeAdminRequest } from "@/lib/admin-auth";
import {
  updateSupportRequest,
  type SupportRequestStatus,
} from "@/lib/admin-data";

const allowedStatuses = new Set<SupportRequestStatus>([
  "new",
  "in_progress",
  "waiting",
  "resolved",
]);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> },
) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { requestId } = await params;
  const id = Number.parseInt(requestId, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid support request ID." }, { status: 400 });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  const status =
    typeof payload.status === "string" && allowedStatuses.has(payload.status as SupportRequestStatus)
      ? (payload.status as SupportRequestStatus)
      : "new";
  const adminReply = typeof payload.adminReply === "string" ? payload.adminReply : null;

  try {
    await updateSupportRequest({ id, status, adminReply });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update support request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
