import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only client with the secret key. The Garmin tables have RLS on and no
// policies, so only this client can read or write them.
export function supabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
