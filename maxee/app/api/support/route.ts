import { randomUUID } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { createSupportRequest } from "@/lib/admin-data";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (typeof payload.company === "string" && payload.company.trim()) {
    return NextResponse.json({ ok: true });
  }

  const requesterName = typeof payload.name === "string" ? payload.name : "";
  const requesterEmail = typeof payload.email === "string" ? payload.email : "";
  const category = typeof payload.category === "string" ? payload.category : "general";
  const subject = typeof payload.subject === "string" ? payload.subject : "";
  const message = typeof payload.message === "string" ? payload.message : "";
  const flowSessionId =
    typeof payload.flowSessionId === "string" && payload.flowSessionId.trim()
      ? payload.flowSessionId.trim()
      : randomUUID();

  try {
    await createSupportRequest({
      flowSessionId,
      requesterName,
      requesterEmail,
      category,
      subject,
      message,
      sourcePath: "/support/contact-us",
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to save support request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
