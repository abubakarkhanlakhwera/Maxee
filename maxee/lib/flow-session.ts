import "server-only";

import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";

import {
  FLOW_SESSION_COOKIE_NAME,
  FLOW_SESSION_MAX_AGE_SECONDS,
} from "@/lib/admin-config";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return !!value && UUID_PATTERN.test(value);
}

export function createFlowSessionId(): string {
  return randomUUID();
}

export function getFlowSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: FLOW_SESSION_MAX_AGE_SECONDS,
  };
}

export async function getOrCreateFlowSessionId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(FLOW_SESSION_COOKIE_NAME)?.value;

  if (isUuid(existing)) {
    return existing;
  }

  const flowSessionId = createFlowSessionId();
  cookieStore.set(
    FLOW_SESSION_COOKIE_NAME,
    flowSessionId,
    getFlowSessionCookieOptions(),
  );

  return flowSessionId;
}
