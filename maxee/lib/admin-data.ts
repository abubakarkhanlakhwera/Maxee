import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/admin-client";

type JsonPrimitive = string | number | boolean | null;
export type JsonObject = Record<string, JsonPrimitive>;

export type PromoCodeRow = {
  id: string;
  code: string;
  description: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  redemption_count: number;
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

export type AdminDashboardData = {
  promoCodes: PromoCodeRow[];
  recentEvents: UserFlowEventRow[];
  metrics: {
    totalPromoCodes: number;
    activePromoCodes: number;
    totalRedemptions: number;
    promoRedemptionsLast24h: number;
    uniqueSessionsLast24h: number;
    downloadClicksLast24h: number;
  };
};

export type PromoUpsertInput = {
  code: string;
  description?: string;
  maxRedemptions?: number | null;
  expiresAt?: string | null;
  isActive?: boolean;
};

export type PromoRedeemInput = {
  code: string;
  flowSessionId: string;
  path: string;
  userAgent?: string | null;
  metadata?: JsonObject;
};

export type PromoRedeemResult = {
  success: boolean;
  message: string;
  promoCode: string | null;
};

const METADATA_KEY_LIMIT = 20;
const METADATA_VALUE_MAX_LENGTH = 240;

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

export async function redeemPromoCode(
  input: PromoRedeemInput,
): Promise<PromoRedeemResult> {
  const code = normalizePromoCode(input.code);
  if (!code) {
    return {
      success: false,
      message: "Promo code is required.",
      promoCode: null,
    };
  }

  const supabase = getSupabaseAdminClient();

  const { data, error } = await supabase.rpc("redeem_promo_code", {
    p_code: code,
    p_flow_session_id: input.flowSessionId,
    p_path: input.path,
    p_user_agent: input.userAgent ?? null,
    p_metadata: normalizeMetadata(input.metadata),
  });

  if (error) {
    console.error("Promo redemption failed", { error, code });
    return {
      success: false,
      message: "Unable to validate promo code right now.",
      promoCode: null,
    };
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return {
      success: false,
      message: "Unexpected promo validation response.",
      promoCode: null,
    };
  }

  return {
    success: Boolean(row.success),
    message:
      typeof row.message === "string" ? row.message : "Promo validation complete.",
    promoCode: typeof row.promo_code === "string" ? row.promo_code : null,
  };
}

export async function upsertPromoCode(input: PromoUpsertInput): Promise<void> {
  const code = normalizePromoCode(input.code);
  if (!code) {
    throw new Error("Promo code cannot be empty.");
  }

  const description = input.description?.trim() || null;
  const maxRedemptions =
    input.maxRedemptions && input.maxRedemptions > 0 ? input.maxRedemptions : null;

  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Promo expiry date is invalid.");
    }
    expiresAt = parsed.toISOString();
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
    max_redemptions: maxRedemptions,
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
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const supabase = getSupabaseAdminClient();

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    promoResult,
    eventResult,
    recentRedeemsResult,
    downloadClicksResult,
    sessionEventsResult,
  ] = await Promise.all([
    supabase
      .from("promo_codes")
      .select(
        "id, code, description, is_active, max_redemptions, redemption_count, expires_at, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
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
  ]);

  if (promoResult.error) {
    throw new Error(`Failed to read promo codes: ${promoResult.error.message}`);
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

  const promoCodes = (promoResult.data ?? []) as PromoCodeRow[];
  const recentEvents = (eventResult.data ?? []).map((row) => ({
    ...row,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as JsonObject)
        : {},
  })) as UserFlowEventRow[];

  const totalPromoCodes = promoCodes.length;
  const activePromoCodes = promoCodes.filter((promo) => promo.is_active).length;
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
    recentEvents,
    metrics: {
      totalPromoCodes,
      activePromoCodes,
      totalRedemptions,
      promoRedemptionsLast24h: recentRedeemsResult.count ?? 0,
      uniqueSessionsLast24h,
      downloadClicksLast24h: downloadClicksResult.count ?? 0,
    },
  };
}
