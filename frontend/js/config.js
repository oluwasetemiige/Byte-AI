// Safe to expose: Supabase project URL and publishable/anon key only.
// Never place a service-role key or AI provider key in frontend code.
export const CONFIG = Object.freeze({
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY",
  API_BASE_URL: "http://127.0.0.1:8000/api/v1"
});
