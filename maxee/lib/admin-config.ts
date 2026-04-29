import "server-only";

export const FLOW_SESSION_COOKIE_NAME = "mx_flow_session";
export const FLOW_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export const PROMO_ACCESS_COOKIE_NAME = "mx_promo_access";
export const PROMO_ACCESS_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function requireServerEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getAdminAccessCode(): string {
  return requireServerEnv("MAXEE_ADMIN_ACCESS_CODE");
}

export function getAdminAllowedEmail(): string {
  return requireServerEnv("MAXEE_ADMIN_EMAIL");
}

export function getSupabaseUrl(): string {
  return requireServerEnv("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabaseAnonKey(): string {
  return requireServerEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export function getSupabaseServiceRoleKey(): string {
  return requireServerEnv("SUPABASE_SERVICE_ROLE_KEY");
}
