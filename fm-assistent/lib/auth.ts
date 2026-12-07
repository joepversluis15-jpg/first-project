import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export function isAllowedEmail(email: string | null | undefined) {
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  return !!allowed && email?.trim().toLowerCase() === allowed;
}

// Returns the logged-in owner, or redirects to /login.
export async function requireOwner() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isAllowedEmail(data.user.email)) redirect("/login");
  return data.user;
}
