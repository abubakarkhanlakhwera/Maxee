/**
 * Frontend Supabase client — used exclusively for authentication (Google OAuth).
 * All data operations go through the FastAPI backend; this client only handles
 * the auth PKCE flow so the code_verifier stays in the Tauri webview context.
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const hasSupabaseConfig = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = hasSupabaseConfig
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
  auth: {
    // Store auth state under a distinct key so it doesn't collide with imax_auth_session
    storageKey: "imax_supabase_auth",
    autoRefreshToken: false, // We manage refresh ourselves via the backend
    persistSession: true, // Needed for PKCE code_verifier persistence
    detectSessionInUrl: false, // We handle the callback manually
  },
})
  : null;
