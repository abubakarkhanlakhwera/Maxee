import { NextResponse, type NextRequest } from "next/server";

import { authorizeAdminRequest } from "@/lib/admin-auth";
import { getAppReleases, upsertAppRelease } from "@/lib/admin-data";

export async function GET(request: NextRequest) {
  const auth = await authorizeAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const data = await getAppReleases();
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load releases.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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

  const version = typeof payload.version === "string" ? payload.version : "";
  const fileUrl = typeof payload.fileUrl === "string" ? payload.fileUrl : "";
  const fileName = typeof payload.fileName === "string" ? payload.fileName : undefined;
  const releaseNotes =
    typeof payload.releaseNotes === "string" ? payload.releaseNotes : undefined;
  const checksumSha256 =
    typeof payload.checksumSha256 === "string" ? payload.checksumSha256 : undefined;
  const channel =
    typeof payload.channel === "string"
      ? (payload.channel as "stable" | "beta" | "alpha")
      : "stable";
  const fileSizeBytes =
    typeof payload.fileSizeBytes === "number" ? payload.fileSizeBytes : null;
  const isActive = typeof payload.isActive === "boolean" ? payload.isActive : true;

  try {
    await upsertAppRelease({
      version,
      fileUrl,
      fileName,
      fileSizeBytes,
      checksumSha256,
      releaseNotes,
      channel,
      isActive,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save release.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
