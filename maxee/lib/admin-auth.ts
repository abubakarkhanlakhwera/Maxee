import "server-only";

import { timingSafeEqual } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import {
  getAdminAccessCode,
  getAdminAllowedEmails,
  getSupabaseAnonKey,
  getSupabaseUrl,
} from "@/lib/admin-config";

export type AdminAuthResult =
  | { ok: true; user: { id: string; email: string } }
  | { ok: false; status: number; error: string };

export function isAdminAccessValid(candidate: string): boolean {
  if (!candidate) {
    return false;
  }

  let expected: string;
  try {
    expected = getAdminAccessCode();
  } catch {
    return false;
  }

  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);

  if (candidateBytes.length !== expectedBytes.length) {
    return false;
  }

  return timingSafeEqual(candidateBytes, expectedBytes);
}

export async function authorizeAdminRequest(request: Request): Promise<AdminAuthResult> {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: "Missing authentication token." };
  }

  const token = match[1].trim();
  if (!token) {
    return { ok: false, status: 401, error: "Missing authentication token." };
  }

  let supabaseUrl = "";
  let anonKey = "";
  let allowedEmails: string[] = [];
  try {
    supabaseUrl = getSupabaseUrl();
    anonKey = getSupabaseAnonKey();
    allowedEmails = getAdminAllowedEmails();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Server configuration error.";
    return { ok: false, status: 500, error: message };
  }

  let userEmail = "";
  let userId = "";

  try {
    const supabase = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return { ok: false, status: 401, error: "Invalid or expired session." };
    }
    userEmail = data.user.email || "";
    userId = data.user.id;
  } catch (err) {
    return { ok: false, status: 401, error: "Invalid or expired session." };
  }

  const normalizedEmail = userEmail.trim().toLowerCase();
  const isAllowed =
    normalizedEmail.length > 0 &&
    allowedEmails.some((email) => email.toLowerCase() === normalizedEmail);

  if (!isAllowed) {
    return { ok: false, status: 403, error: "Not authorized for admin access." };
  }

  return { ok: true, user: { id: userId, email: userEmail } };
}
