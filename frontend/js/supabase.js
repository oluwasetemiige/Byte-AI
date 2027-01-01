import { CONFIG } from "./config.js";

if (!window.supabase?.createClient) {
  throw new Error("Supabase SDK did not load. Check your internet connection.");
}

export const supabase = window.supabase.createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_ANON_KEY,
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
window.byteSupabase = supabase;
