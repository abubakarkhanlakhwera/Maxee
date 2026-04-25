import { NextResponse, type NextRequest } from "next/server";

import {
  FLOW_SESSION_COOKIE_NAME,
  PROMO_ACCESS_COOKIE_NAME,
} from "@/lib/admin-config";
import { logFlowEvent } from "@/lib/admin-data";
import {
  createFlowSessionId,
  getFlowSessionCookieOptions,
  isUuid,
} from "@/lib/flow-session";

const WINDOWS_DOWNLOAD_URL =
  process.env.NEXT_PUBLIC_WINDOWS_DOWNLOAD_URL ||
  "/downloads/maxee_0.1.0_x64_en-US.msi";

export async function GET(request: NextRequest) {
  const promoCookieValue = request.cookies.get(PROMO_ACCESS_COOKIE_NAME)?.value;
  if (!promoCookieValue) {
    const blockedUrl = new URL("/download?promo=required", request.url);
    return NextResponse.redirect(blockedUrl);
  }

  let flowSessionId = request.cookies.get(FLOW_SESSION_COOKIE_NAME)?.value;
  let setFlowSessionCookie = false;

  if (!isUuid(flowSessionId)) {
    flowSessionId = createFlowSessionId();
    setFlowSessionCookie = true;
  }

  await logFlowEvent({
    flowSessionId,
    eventName: "download_click",
    path: "/api/download",
    metadata: {
      source: "download_redirect",
      target: WINDOWS_DOWNLOAD_URL,
    },
  });

  const targetUrl = new URL(WINDOWS_DOWNLOAD_URL, request.nextUrl.origin);
  const response = NextResponse.redirect(targetUrl);

  if (setFlowSessionCookie) {
    response.cookies.set(
      FLOW_SESSION_COOKIE_NAME,
      flowSessionId,
      getFlowSessionCookieOptions(),
    );
  }

  return response;
}
