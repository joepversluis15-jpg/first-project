"use server";

import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { isAllowedEmail } from "@/lib/auth";

export type LoginState = { status: "idle" | "sent" | "error"; message?: string };

export async function sendLoginLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  // Same answer for unknown addresses, so the page doesn't reveal who may log in.
  if (!isAllowedEmail(email)) return { status: "sent" };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  // Implicit flow: the link carries the session itself, so it also works when the
  // email is opened on another device than the one that asked for it (PKCE doesn't).
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { status: "error", message: error.message };
  return { status: "sent" };
}
