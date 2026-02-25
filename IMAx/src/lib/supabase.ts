/**
 * Frontend Supabase client — used exclusively for authentication (Google OAuth).
 * All data operations go through the FastAPI backend; this client only handles
 * the auth PKCE flow so the code_verifier stays in the Tauri webview context.
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://eogakqfpjpullrtovyzd.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvZ2FrcWZwanB1bGxydG92eXpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE2NjE5OTAsImV4cCI6MjA4NzIzNzk5MH0.IfQhVPtDk7glfTxeY2M7hmlJGN4rb--TkWgMm1_NPPg";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // Store auth state under a distinct key so it doesn't collide with imax_auth_session
    storageKey: "imax_supabase_auth",
    autoRefreshToken: false, // We manage refresh ourselves via the backend
    persistSession: true, // Needed for PKCE code_verifier persistence
    detectSessionInUrl: false, // We handle the callback manually
  },
});
