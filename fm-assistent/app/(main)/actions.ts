"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FORMATIONS } from "@/lib/scoring";
import { SAVE_COOKIE, activeSave, listSaves } from "@/lib/fm";

export async function chooseSave(id: string) {
  await requireOwner();
  const saves = await listSaves();
  if (!saves.some((s) => s.id === id)) return;
  (await cookies()).set(SAVE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365, path: "/" });
  revalidatePath("/", "layout");
}

/** Formatie of vergelijkingscompetitie opslaan bij de save, zodat elk apparaat ze kent. */
export async function setSetting(key: "formation" | "competition_id", value: string) {
  await requireOwner();
  const save = await activeSave();
  if (!save) return;
  const settings = { ...save.settings };
  if (key === "formation") {
    if (!FORMATIONS[value]) return;
    settings.formation = value;
  } else if (value === "") {
    delete settings.competition_id;
  } else {
    const id = Number(value);
    if (!Number.isInteger(id)) return;
    settings.competition_id = id;
  }
  const { error } = await supabaseAdmin().from("fm_saves").update({ settings }).eq("id", save.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
