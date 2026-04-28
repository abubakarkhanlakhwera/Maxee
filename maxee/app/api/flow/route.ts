import { NextResponse, type NextRequest } from "next/server";

import { FLOW_SESSION_COOKIE_NAME } from "@/lib/admin-config";
import { logFlowEvent } from "@/lib/admin-data";
import {
  createFlowSessionId,
  getFlowSessionCookieOptions,
  isUuid,
} from "@/lib/flow-session";

const EVENT_NAME_PATTERN = /^[a-z0-9_:-]{2,60}$/i;

function toSafePath(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback.slice(0, 180);
  }

  const normalized = value.trim();
  if (!normalized.startsWith("/")) {
    return fallback.slice(0, 180);
  }

  return normalized.slice(0, 180);
}

function toSafeEventName(value: unknown): string {
  if (typeof value === "string" && EVENT_NAME_PATTERN.test(value)) {
    return value;
  }

  return "page_view";
}

function toSafeMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown> = {};

  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  let flowSessionId = request.cookies.get(FLOW_SESSION_COOKIE_NAME)?.value;
  let setFlowSessionCookie = false;

  if (!isUuid(flowSessionId)) {
    flowSessionId = createFlowSessionId();
    setFlowSessionCookie = true;
  }

  const canLog = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (canLog) {
    try {
      await logFlowEvent({
        flowSessionId,
        eventName: toSafeEventName(payload.eventName),
        path: toSafePath(payload.path, request.nextUrl.pathname),
        promoCode: typeof payload.promoCode === "string" ? payload.promoCode : null,
        metadata: {
          ...toSafeMetadata(payload.metadata),
          source: "flow_api",
        },
      });
    } catch (error) {
      console.error("Flow tracking failed", { error });
    }
  }

  const response = NextResponse.json({ ok: true, logged: canLog });

  if (setFlowSessionCookie) {
    response.cookies.set(
      FLOW_SESSION_COOKIE_NAME,
      flowSessionId,
      getFlowSessionCookieOptions(),
    );
  }

  return response;
}
