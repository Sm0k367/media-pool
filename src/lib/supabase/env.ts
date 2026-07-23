/** Supabase env helpers — never log secret values */

export function supabaseUrl(): string | null {
  const u =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  return u || null;
}

export function supabaseAnonKey(): string | null {
  const k =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "";
  return k || null;
}

export function supabaseServiceKey(): string | null {
  const k =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    "";
  return k || null;
}

export function supabaseConfigured(): boolean {
  return !!(supabaseUrl() && supabaseAnonKey());
}

/** Server can sync when anon key present (user JWT) or service role */
export function supabaseServerReady(): boolean {
  return !!(supabaseUrl() && (supabaseAnonKey() || supabaseServiceKey()));
}
