import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "./supabase/server";
import { isLocalHost, localMode } from "./local";

export function isAllowedEmail(email: string | null | undefined) {
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  return !!allowed && email?.trim().toLowerCase() === allowed;
}

// Returns the logged-in owner, or redirects to /login.
export async function requireOwner() {
  if (localMode()) {
    // Alleen verzoeken van deze pc zelf; de proxy houdt de rest al tegen.
    if (!isLocalHost((await headers()).get("host"))) redirect("/login");
    return { id: "local", email: process.env.ALLOWED_EMAIL ?? null };
  }
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isAllowedEmail(data.user.email)) redirect("/login");
  return data.user;
}
