import { NextResponse, type NextRequest } from "next/server";

import { FLOW_SESSION_COOKIE_NAME } from "@/lib/admin-config";
import { getActiveRelease, logFlowEvent } from "@/lib/admin-data";
import {
  createFlowSessionId,
  getFlowSessionCookieOptions,
  isUuid,
} from "@/lib/flow-session";

export async function GET(request: NextRequest) {
  let flowSessionId = request.cookies.get(FLOW_SESSION_COOKIE_NAME)?.value;
  let setFlowSessionCookie = false;

  if (!isUuid(flowSessionId)) {
    flowSessionId = createFlowSessionId();
    setFlowSessionCookie = true;
  }

  const release = await getActiveRelease();

  try {
    await logFlowEvent({
      flowSessionId,
      eventName: "download_click",
      path: "/api/download",
      metadata: {
        source: "download_redirect",
        target: release.file_url,
        release_id: release.id,
        version: release.version,
        file_name: release.file_name,
        channel: release.channel,
      },
    });
  } catch (error) {
    console.error("Download flow tracking failed", { error });
  }

  const response = new NextResponse(null, {
    status: 307,
    headers: {
      Location: release.file_url,
    },
  });

  if (setFlowSessionCookie) {
    response.cookies.set(
      FLOW_SESSION_COOKIE_NAME,
      flowSessionId,
      getFlowSessionCookieOptions(),
    );
  }

  return response;
}
