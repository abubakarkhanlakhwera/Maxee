/**
 * Frontend Supabase client - used exclusively for authentication (Google OAuth).
 * All data operations go through the FastAPI backend; this client only handles
 * the auth PKCE flow so the code_verifier stays in the active webview context.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_SUPABASE_URL = "https://eogakqfpjpullrtovyzd.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_CcHScaRqalVUB4BMNJIoRQ_jFemOR03";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL) as string | undefined;
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY) as
  | string
  | undefined;
const hasSupabaseConfig = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const createAuthClient = (url: string, anonKey: string): SupabaseClient =>
  createClient(url, anonKey, {
    auth: {
      storageKey: "imax_supabase_auth",
      autoRefreshToken: false,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });

export const supabase = hasSupabaseConfig
  ? createAuthClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null;

let runtimeSupabase: SupabaseClient | null = supabase;

export const getSupabaseAuthClient = async (): Promise<SupabaseClient | null> => {
  if (runtimeSupabase) return runtimeSupabase;

  try {
    const { getBackendUrl } = await import("@/config/constants");
    const res = await fetch(`${getBackendUrl()}/api/auth/public-config`);
    if (!res.ok) return null;

    const config = (await res.json()) as {
      supabaseUrl?: string;
      supabaseAnonKey?: string;
    };

    if (!config.supabaseUrl || !config.supabaseAnonKey) return null;

    runtimeSupabase = createAuthClient(config.supabaseUrl, config.supabaseAnonKey);
    return runtimeSupabase;
  } catch {
    return null;
  }
};
