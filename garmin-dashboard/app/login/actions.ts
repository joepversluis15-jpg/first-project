"use server";

import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { isAllowedEmail } from "@/lib/auth";

export type LoginState = { status: "idle" | "sent" | "error"; message?: string };

export async function sendLoginLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  // Same answer for unknown addresses, so the page doesn't reveal who may log in.
  if (!isAllowedEmail(email)) return { status: "sent" };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { status: "error", message: error.message };
  return { status: "sent" };
}
