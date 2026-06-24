import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin-client";

type JsonPrimitive = string | number | boolean | null;
export type JsonObject = Record<string, JsonPrimitive>;

export type PromoCodeRow = {
  id: string;
  code: string;
  description: string | null;
  feature_key: string;
  assigned_user_id: string | null;
  assigned_email: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  redemption_count: number;
  grant_duration_days: number | null;
  grant_expires_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type UserFlowEventRow = {
  id: number;
  flow_session_id: string | null;
  event_name: string | null;
  path: string | null;
  promo_code: string | null;
  metadata: JsonObject;
  created_at: string;
};

export type SupportRequestStatus = "new" | "in_progress" | "waiting" | "resolved";

export type SupportRequestRow = {
  id: number;
  requester_name: string;
  requester_email: string;
  category: string;
  subject: string;
  message: string;
  status: SupportRequestStatus;
  priority: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

export type PromoRedemptionRow = {
  id: string;
  promo_code_id: string;
  promo_code: string | null;
  user_id: string | null;
  feature_key: string;
  flow_session_id: string | null;
  path: string | null;
  metadata: JsonObject;
  redeemed_at: string;
  expires_at: string;
};

export type UserFeatureEntitlementRow = {
  id: string;
  user_id: string;
  feature_key: string;
  is_active: boolean;
  starts_at: string;
  expires_at: string | null;
  source: string;
  promo_code_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AppReleaseRow = {
  id: string;
  app_key: string;
  version: string;
  platform: string;
  channel: "stable" | "beta" | "alpha";
  file_name: string;
  file_url: string;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  release_notes: string | null;
  is_active: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
};

export type AdminDashboardData = {
  promoCodes: PromoCodeRow[];
  promoRedemptions: PromoRedemptionRow[];
  entitlements: UserFeatureEntitlementRow[];
  recentEvents: UserFlowEventRow[];
  supportRequests: SupportRequestRow[];
  appReleases: AppReleaseRow[];
  activeRelease: AppReleaseRow | null;
  metrics: {
    totalPromoCodes: number;
    activePromoCodes: number;
    assignedPromoCodes: number;
    totalRedemptions: number;
    promoRedemptionsLast24h: number;
    uniqueSessionsLast24h: number;
    downloadClicksLast24h: number;
    activeAnalyticsEntitlements: number;
    totalAnalyticsEntitlements: number;
    openSupportRequests: number;
    supportRequestsLast24h: number;
    totalReleases: number;
    activeReleases: number;
  };
};

export type PromoUpsertInput = {
  code: string;
  description?: string;
  maxRedemptions?: number | null;
  expiresAt?: string | null;
  assignedUserId?: string | null;
  assignedEmail?: string | null;
  grantDurationDays?: number | null;
  grantExpiresAt?: string | null;
  isActive?: boolean;
};

export type AppReleaseUpsertInput = {
  version: string;
  fileUrl: string;
  fileName?: string;
  fileSizeBytes?: number | null;
  checksumSha256?: string | null;
  releaseNotes?: string | null;
  channel?: "stable" | "beta" | "alpha";
  isActive?: boolean;
};

const METADATA_KEY_LIMIT = 20;
const METADATA_VALUE_MAX_LENGTH = 240;
const SUPPORT_TEXT_LIMIT = 4000;
const DEFAULT_RELEASE_VERSION = "v0.1.0";
const DEFAULT_RELEASE_FILE_NAME = "maxee_0.1.0_x64_en-US.msi";
const DEFAULT_RELEASE_PATH = "/downloads/v0.1.0/maxee_0.1.0_x64_en-US.msi";
const RELEASE_VERSION_PATTERN = /^v\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/;
const RELEASE_FILE_PATTERN = /^maxee_\d+\.\d+\.\d+(?:_\d+)?_x64_en-US\.msi$/;
const RELEASE_CHANNELS = new Set(["stable", "beta", "alpha"]);

export const RELEASE_NAMING_CONVENTION =
  "Version: vMAJOR.MINOR.PATCH. MSI: maxee_MAJOR.MINOR.PATCH_x64_en-US.msi";

const supportStatuses = new Set<SupportRequestStatus>([
  "new",
  "in_progress",
  "waiting",
  "resolved",
]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizePromoCode(rawCode: string): string {
  return rawCode.trim().toUpperCase().replace(/\s+/g, "");
}

function normalizeMetadata(metadata: unknown): JsonObject {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }

  const normalized: JsonObject = {};
  for (const [key, rawValue] of Object.entries(metadata).slice(0, METADATA_KEY_LIMIT)) {
    if (!key) {
      continue;
    }

    if (
      typeof rawValue === "string" ||
      typeof rawValue === "number" ||
      typeof rawValue === "boolean" ||
      rawValue === null
    ) {
      normalized[key] =
        typeof rawValue === "string"
          ? rawValue.slice(0, METADATA_VALUE_MAX_LENGTH)
          : rawValue;
      continue;
    }

    normalized[key] = JSON.stringify(rawValue).slice(0, METADATA_VALUE_MAX_LENGTH);
  }

  return normalized;
}

function normalizeSupportField(value: unknown, maxLength = SUPPORT_TEXT_LIMIT): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizeSupportStatus(value: unknown): SupportRequestStatus {
  return typeof value === "string" && supportStatuses.has(value as SupportRequestStatus)
    ? (value as SupportRequestStatus)
    : "new";
}

function normalizeReleaseVersion(rawVersion: string): string {
  const trimmed = rawVersion.trim();
  const version = trimmed.startsWith("v") ? trimmed : `v${trimmed}`;

  if (!RELEASE_VERSION_PATTERN.test(version)) {
    throw new Error("Use version format vMAJOR.MINOR.PATCH, for example v0.1.0.");
  }

  return version;
}

function releaseVersionToFileVersion(version: string): string {
  return version.replace(/^v/, "").split("-")[0] || "0.1.0";
}

function normalizeReleaseFileName(version: string, rawFileName?: string): string {
  const fileName =
    rawFileName?.trim() || `maxee_${releaseVersionToFileVersion(version)}_x64_en-US.msi`;

  if (!RELEASE_FILE_PATTERN.test(fileName)) {
    throw new Error(
      "Use MSI filename format maxee_MAJOR.MINOR.PATCH_x64_en-US.msi.",
    );
  }

  return fileName;
}

function normalizeReleaseChannel(rawChannel?: string): "stable" | "beta" | "alpha" {
  const channel = rawChannel?.trim().toLowerCase() || "stable";

  if (!RELEASE_CHANNELS.has(channel)) {
    throw new Error("Release channel must be stable, beta, or alpha.");
  }

  return channel as "stable" | "beta" | "alpha";
}

function normalizeReleaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  const driveOpenMatch = trimmed.match(/[?&]id=([^&#]+)/i);
  const url = driveFileMatch?.[1]
    ? `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`
    : driveOpenMatch?.[1] && trimmed.includes("drive.google.com")
      ? `https://drive.google.com/uc?export=download&id=${driveOpenMatch[1]}`
      : trimmed;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Enter a valid HTTPS download URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Release download URL must use HTTPS.");
  }

  return parsed.toString();
}

function normalizeFileSizeBytes(value?: number | null): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("File size must be a positive number of bytes.");
  }

  return Math.round(value);
}

function normalizeChecksum(value?: string | null): string | null {
  const checksum = value?.trim().toLowerCase() || null;
  if (!checksum) {
    return null;
  }

  if (!/^[a-f0-9]{64}$/.test(checksum)) {
    throw new Error("SHA-256 checksum must be 64 hexadecimal characters.");
  }

  return checksum;
}

function fallbackRelease(): AppReleaseRow {
  const now = new Date().toISOString();

  return {
    id: "fallback",
    app_key: "maxee",
    version: DEFAULT_RELEASE_VERSION,
    platform: "windows-x64",
    channel: "stable",
    file_name: DEFAULT_RELEASE_FILE_NAME,
    file_url:
      process.env.NEXT_PUBLIC_WINDOWS_DOWNLOAD_URL ||
      DEFAULT_RELEASE_PATH,
    file_size_bytes: 10_194_944,
    checksum_sha256:
      "873ef312af8ade553f8ee4554c09f47c2d08af603187f4f5c7bb2b5953aaaa67",
    release_notes: "Bundled v0.1.0 Windows x64 MSI release.",
    is_active: true,
    published_at: now,
    created_at: now,
    updated_at: now,
  };
}

function supportRequestFromEvent(row: {
  id: number;
  metadata: unknown;
  created_at: string;
}): SupportRequestRow {
  const metadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};

  return {
    id: row.id,
    requester_name: normalizeSupportField(metadata.requester_name, 120) || "Unknown",
    requester_email: normalizeSupportField(metadata.requester_email, 240),
    category: normalizeSupportField(metadata.category, 80) || "general",
    subject: normalizeSupportField(metadata.subject, 180) || "Support request",
    message: normalizeSupportField(metadata.message),
    status: normalizeSupportStatus(metadata.status),
    priority: normalizeSupportField(metadata.priority, 40) || "normal",
    admin_reply: normalizeSupportField(metadata.admin_reply) || null,
    replied_at: normalizeSupportField(metadata.replied_at, 80) || null,
    created_at: row.created_at,
  };
}

export async function logFlowEvent(input: {
  flowSessionId: string;
  eventName: string;
  path?: string | null;
  promoCode?: string | null;
  metadata?: JsonObject;
}): Promise<void> {
  const supabase = getSupabaseAdminClient();

  // Map modern fields to legacy columns for Supabase schema compatibility
  // Legacy columns (NOT NULL, required): session_id (text), event_type (text), path (text)
  const { error } = await supabase.from("user_flow_events").insert({
    // Legacy columns (NOT NULL, required for existing schema)
    session_id: String(input.flowSessionId), // Convert UUID to text
    event_type: input.eventName,
    path: input.path || "/unknown", // path is NOT NULL with no default
    // Modern columns (for new dashboard/analytics)
    flow_session_id: input.flowSessionId,
    event_name: input.eventName,
    promo_code: input.promoCode ? normalizePromoCode(input.promoCode) : null,
    metadata: normalizeMetadata(input.metadata),
  });

  if (error) {
    console.error("Failed to log user flow event", {
      error,
      eventName: input.eventName,
      flowSessionId: input.flowSessionId,
    });
  }
}

export async function createSupportRequest(input: {
  flowSessionId: string;
  requesterName: string;
  requesterEmail: string;
  category: string;
  subject: string;
  message: string;
  sourcePath?: string | null;
}): Promise<void> {
  const requesterName = normalizeSupportField(input.requesterName, 120);
  const requesterEmail = normalizeSupportField(input.requesterEmail, 240).toLowerCase();
  const category = normalizeSupportField(input.category, 80) || "general";
  const subject = normalizeSupportField(input.subject, 180);
  const message = normalizeSupportField(input.message);

  if (!requesterEmail || !requesterEmail.includes("@")) {
    throw new Error("Enter a valid email address.");
  }

  if (!subject || subject.length < 4) {
    throw new Error("Enter a clear support subject.");
  }

  if (!message || message.length < 12) {
    throw new Error("Describe the issue in at least 12 characters.");
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("user_flow_events").insert({
    session_id: input.flowSessionId,
    event_type: "support_request",
    path: input.sourcePath || "/support/contact-us",
    flow_session_id: input.flowSessionId,
    event_name: "support_request",
    promo_code: null,
    metadata: {
      requester_name: requesterName || "Unknown",
      requester_email: requesterEmail,
      category,
      subject,
      message,
      status: "new",
      priority: category === "security" ? "high" : "normal",
      source: "contact_form",
    },
  });

  if (error) {
    throw new Error(`Failed to save support request: ${error.message}`);
  }
}

export async function updateSupportRequest(input: {
  id: number;
  status: SupportRequestStatus;
  adminReply?: string | null;
}): Promise<void> {
  const status = normalizeSupportStatus(input.status);
  const adminReply = normalizeSupportField(input.adminReply);
  const supabase = getSupabaseAdminClient();

  const { data, error: readError } = await supabase
    .from("user_flow_events")
    .select("metadata")
    .eq("id", input.id)
    .eq("event_name", "support_request")
    .single();

  if (readError) {
    throw new Error(`Failed to read support request: ${readError.message}`);
  }

  const existing =
    data?.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)
      ? (data.metadata as Record<string, unknown>)
      : {};

  const metadata: Record<string, unknown> = {
    ...existing,
    status,
    admin_reply: adminReply || null,
    replied_at: adminReply ? new Date().toISOString() : existing.replied_at || null,
  };

  const { error: updateError } = await supabase
    .from("user_flow_events")
    .update({ metadata })
    .eq("id", input.id)
    .eq("event_name", "support_request");

  if (updateError) {
    throw new Error(`Failed to update support request: ${updateError.message}`);
  }
}

export async function upsertPromoCode(input: PromoUpsertInput): Promise<void> {
  const code = normalizePromoCode(input.code);
  if (!code) {
    throw new Error("Promo code cannot be empty.");
  }

  const description = input.description?.trim() || null;
  const maxRedemptions =
    input.maxRedemptions && input.maxRedemptions > 0 ? input.maxRedemptions : null;
  const assignedUserId = input.assignedUserId?.trim() || null;
  const assignedEmail = input.assignedEmail?.trim().toLowerCase() || null;

  if (assignedUserId && !UUID_PATTERN.test(assignedUserId)) {
    throw new Error("Assigned Supabase user ID must be a valid UUID.");
  }

  if (assignedEmail && !EMAIL_PATTERN.test(assignedEmail)) {
    throw new Error("Assigned email is invalid.");
  }
  const grantDurationDays =
    input.grantDurationDays && input.grantDurationDays > 0
      ? input.grantDurationDays
      : null;

  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Promo expiry date is invalid.");
    }
    expiresAt = parsed.toISOString();
  }

  let grantExpiresAt: string | null = null;
  if (input.grantExpiresAt) {
    const parsed = new Date(input.grantExpiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Grant expiry date is invalid.");
    }
    grantExpiresAt = parsed.toISOString();
  }

  const supabase = getSupabaseAdminClient();
  const { data: existingRows, error: readError } = await supabase
    .from("promo_codes")
    .select("id")
    .eq("code", code)
    .order("created_at", { ascending: true })
    .limit(1);

  if (readError) {
    throw new Error(`Failed to read promo code: ${readError.message}`);
  }

  const payload = {
    code,
    description,
    feature_key: "analytics",
    assigned_user_id: assignedUserId,
    assigned_email: assignedEmail,
    max_redemptions: maxRedemptions,
    grant_duration_days: grantDurationDays,
    grant_expires_at: grantExpiresAt,
    expires_at: expiresAt,
    is_active: input.isActive ?? true,
  };

  const existingId = existingRows?.[0]?.id as string | undefined;

  if (existingId) {
    const { error: updateError } = await supabase
      .from("promo_codes")
      .update(payload)
      .eq("id", existingId);

    if (updateError) {
      throw new Error(`Failed to update promo code: ${updateError.message}`);
    }
    return;
  }

  const { error: insertError } = await supabase.from("promo_codes").insert({
    ...payload,
    redemption_count: 0,
  });

  if (insertError) {
    throw new Error(`Failed to create promo code: ${insertError.message}`);
  }
}

export async function getAppReleases(): Promise<AppReleaseRow[]> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("app_releases")
    .select(
      "id, app_key, version, platform, channel, file_name, file_url, file_size_bytes, checksum_sha256, release_notes, is_active, published_at, created_at, updated_at",
    )
    .eq("app_key", "maxee")
    .eq("platform", "windows-x64")
    .order("published_at", { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(`Failed to read app releases: ${error.message}`);
  }

  return (data ?? []) as AppReleaseRow[];
}

export async function getActiveRelease(): Promise<AppReleaseRow> {
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("app_releases")
      .select(
        "id, app_key, version, platform, channel, file_name, file_url, file_size_bytes, checksum_sha256, release_notes, is_active, published_at, created_at, updated_at",
      )
      .eq("app_key", "maxee")
      .eq("platform", "windows-x64")
      .eq("channel", "stable")
      .eq("is_active", true)
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Failed to read active app release; using fallback", { error });
      return fallbackRelease();
    }

    return (data as AppReleaseRow | null) ?? fallbackRelease();
  } catch (error) {
    console.error("Failed to initialize release lookup; using fallback", { error });
    return fallbackRelease();
  }
}

export async function upsertAppRelease(input: AppReleaseUpsertInput): Promise<void> {
  const version = normalizeReleaseVersion(input.version);
  const channel = normalizeReleaseChannel(input.channel);
  const fileName = normalizeReleaseFileName(version, input.fileName);
  const fileUrl = normalizeReleaseUrl(input.fileUrl);
  const fileSizeBytes = normalizeFileSizeBytes(input.fileSizeBytes);
  const checksumSha256 = normalizeChecksum(input.checksumSha256);
  const releaseNotes = input.releaseNotes?.trim().slice(0, 4000) || null;
  const isActive = input.isActive ?? true;
  const supabase = getSupabaseAdminClient();

  const { data: existingRows, error: readError } = await supabase
    .from("app_releases")
    .select("id")
    .eq("app_key", "maxee")
    .eq("platform", "windows-x64")
    .eq("channel", channel)
    .eq("version", version)
    .limit(1);

  if (readError) {
    throw new Error(`Failed to read app release: ${readError.message}`);
  }

  if (isActive) {
    const { error: deactivateError } = await supabase
      .from("app_releases")
      .update({ is_active: false })
      .eq("app_key", "maxee")
      .eq("platform", "windows-x64")
      .eq("channel", channel)
      .eq("is_active", true);

    if (deactivateError) {
      throw new Error(`Failed to deactivate previous release: ${deactivateError.message}`);
    }
  }

  const payload = {
    app_key: "maxee",
    version,
    platform: "windows-x64",
    channel,
    file_name: fileName,
    file_url: fileUrl,
    file_size_bytes: fileSizeBytes,
    checksum_sha256: checksumSha256,
    release_notes: releaseNotes,
    is_active: isActive,
    published_at: new Date().toISOString(),
  };

  const existingId = existingRows?.[0]?.id as string | undefined;

  if (existingId) {
    const { error: updateError } = await supabase
      .from("app_releases")
      .update(payload)
      .eq("id", existingId);

    if (updateError) {
      throw new Error(`Failed to update app release: ${updateError.message}`);
    }
    return;
  }

  const { error: insertError } = await supabase.from("app_releases").insert(payload);

  if (insertError) {
    throw new Error(`Failed to create app release: ${insertError.message}`);
  }
}

export async function setPromoCodeActive(
  promoCodeId: string,
  isActive: boolean,
): Promise<void> {
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase
    .from("promo_codes")
    .update({ is_active: isActive })
    .eq("id", promoCodeId);

  if (error) {
    throw new Error(`Failed to update promo status: ${error.message}`);
  }

  const { error: entitlementError } = await supabase
    .from("user_feature_entitlements")
    .update({
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("promo_code_id", promoCodeId)
    .eq("feature_key", "analytics");

  if (entitlementError) {
    throw new Error(`Failed to update bound entitlements: ${entitlementError.message}`);
  }
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const supabase = getSupabaseAdminClient();

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    promoResult,
    redemptionResult,
    entitlementListResult,
    eventResult,
    recentRedeemsResult,
    downloadClicksResult,
    sessionEventsResult,
    entitlementResult,
    supportResult,
    recentSupportResult,
    releaseResult,
  ] = await Promise.all([
    supabase
      .from("promo_codes")
      .select(
        "id, code, description, feature_key, assigned_user_id, assigned_email, is_active, max_redemptions, redemption_count, grant_duration_days, grant_expires_at, expires_at, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("promo_redemptions")
      .select(
        "id, promo_code_id, promo_code, user_id, feature_key, flow_session_id, path, metadata, redeemed_at, expires_at",
      )
      .order("redeemed_at", { ascending: false })
      .limit(200),
    supabase
      .from("user_feature_entitlements")
      .select(
        "id, user_id, feature_key, is_active, starts_at, expires_at, source, promo_code_id, created_at, updated_at",
      )
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase
      .from("user_flow_events")
      .select("id, flow_session_id, event_name, path, promo_code, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("user_flow_events")
      .select("id", { count: "exact", head: true })
      .eq("event_name", "promo_redeemed")
      .gte("created_at", since),
    supabase
      .from("user_flow_events")
      .select("id", { count: "exact", head: true })
      .eq("event_name", "download_click")
      .gte("created_at", since),
    supabase
      .from("user_flow_events")
      .select("flow_session_id")
      .gte("created_at", since)
      .limit(5000),
    supabase
      .from("user_feature_entitlements")
      .select("id", { count: "exact", head: true })
      .eq("feature_key", "analytics")
      .eq("is_active", true),
    supabase
      .from("user_flow_events")
      .select("id, metadata, created_at")
      .eq("event_name", "support_request")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("user_flow_events")
      .select("id", { count: "exact", head: true })
      .eq("event_name", "support_request")
      .gte("created_at", since),
    supabase
      .from("app_releases")
      .select(
        "id, app_key, version, platform, channel, file_name, file_url, file_size_bytes, checksum_sha256, release_notes, is_active, published_at, created_at, updated_at",
      )
      .eq("app_key", "maxee")
      .eq("platform", "windows-x64")
      .order("published_at", { ascending: false })
      .limit(50),
  ]);

  if (promoResult.error) {
    throw new Error(`Failed to read promo codes: ${promoResult.error.message}`);
  }

  if (redemptionResult.error) {
    throw new Error(`Failed to read promo redemptions: ${redemptionResult.error.message}`);
  }

  if (entitlementListResult.error) {
    throw new Error(
      `Failed to read feature entitlements: ${entitlementListResult.error.message}`,
    );
  }

  if (eventResult.error) {
    throw new Error(`Failed to read flow events: ${eventResult.error.message}`);
  }

  if (recentRedeemsResult.error) {
    throw new Error(`Failed to read promo redemptions: ${recentRedeemsResult.error.message}`);
  }

  if (downloadClicksResult.error) {
    throw new Error(`Failed to read download clicks: ${downloadClicksResult.error.message}`);
  }

  if (sessionEventsResult.error) {
    throw new Error(`Failed to read flow sessions: ${sessionEventsResult.error.message}`);
  }

  if (entitlementResult.error) {
    throw new Error(`Failed to read analytics entitlements: ${entitlementResult.error.message}`);
  }

  if (supportResult.error) {
    throw new Error(`Failed to read support requests: ${supportResult.error.message}`);
  }

  if (recentSupportResult.error) {
    throw new Error(`Failed to read recent support requests: ${recentSupportResult.error.message}`);
  }

  if (releaseResult.error) {
    throw new Error(`Failed to read app releases: ${releaseResult.error.message}`);
  }

  const promoCodes = (promoResult.data ?? []) as PromoCodeRow[];
  const promoRedemptions = (redemptionResult.data ?? []).map((row) => ({
    ...row,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as JsonObject)
        : {},
  })) as PromoRedemptionRow[];
  const entitlements = (entitlementListResult.data ?? []) as UserFeatureEntitlementRow[];
  const recentEvents = (eventResult.data ?? []).map((row) => ({
    ...row,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as JsonObject)
        : {},
  })) as UserFlowEventRow[];
  const supportRequests = (supportResult.data ?? []).map(supportRequestFromEvent);
  const appReleases = (releaseResult.data ?? []) as AppReleaseRow[];
  const activeRelease =
    appReleases.find(
      (release) =>
        release.channel === "stable" &&
        release.platform === "windows-x64" &&
        release.is_active,
    ) ?? null;

  const totalPromoCodes = promoCodes.length;
  const activePromoCodes = promoCodes.filter((promo) => promo.is_active).length;
  const assignedPromoCodes = promoCodes.filter(
    (promo) => promo.assigned_email || promo.assigned_user_id,
  ).length;
  const totalRedemptions = promoCodes.reduce(
    (sum, promo) => sum + (promo.redemption_count ?? 0),
    0,
  );
  const uniqueSessionsLast24h = new Set(
    (sessionEventsResult.data ?? [])
      .map((row) => row.flow_session_id)
      .filter((value): value is string => typeof value === "string" && value.length > 0),
  ).size;

  return {
    promoCodes,
    promoRedemptions,
    entitlements,
    recentEvents,
    supportRequests,
    appReleases,
    activeRelease,
    metrics: {
      totalPromoCodes,
      activePromoCodes,
      assignedPromoCodes,
      totalRedemptions,
      promoRedemptionsLast24h: recentRedeemsResult.count ?? 0,
      uniqueSessionsLast24h,
      downloadClicksLast24h: downloadClicksResult.count ?? 0,
      activeAnalyticsEntitlements: entitlementResult.count ?? 0,
      totalAnalyticsEntitlements: entitlements.filter(
        (entitlement) => entitlement.feature_key === "analytics",
      ).length,
      openSupportRequests: supportRequests.filter(
        (request) => request.status !== "resolved",
      ).length,
      supportRequestsLast24h: recentSupportResult.count ?? 0,
      totalReleases: appReleases.length,
      activeReleases: appReleases.filter((release) => release.is_active).length,
    },
  };
}
