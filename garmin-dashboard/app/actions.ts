"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { syncGarmin } from "@/lib/garmin";
import { supabaseServer } from "@/lib/supabase/server";

export async function syncNow(): Promise<{ ok: boolean; message: string }> {
  await requireOwner();
  const result = await syncGarmin(7);
  revalidatePath("/");
  return result;
}

export async function logout() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
