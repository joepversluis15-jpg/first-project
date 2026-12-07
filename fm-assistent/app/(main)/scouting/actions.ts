"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { activeSave } from "@/lib/fm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { extractScreenshot, matchPlayer, saveScouted } from "@/lib/scouting";

export type UploadResult =
  | { ok: true; players: { name: string; status: "nieuw" | "bijgewerkt"; matched: boolean }[] }
  | { ok: false; message: string };

const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function uploadScreenshot(formData: FormData): Promise<UploadResult> {
  await requireOwner();
  const save = await activeSave();
  if (!save) return { ok: false, message: "Geen save gevonden." };
  const file = formData.get("image");
  if (!(file instanceof File) || !TYPES.has(file.type)) return { ok: false, message: "Alleen PNG, JPEG of WebP." };
  if (file.size > 4 * 1024 * 1024) return { ok: false, message: "Afbeelding is groter dan 4 MB." };

  try {
    const extracted = await extractScreenshot(new Uint8Array(await file.arrayBuffer()), file.type);
    const players = [];
    for (const p of extracted) {
      const match = await matchPlayer(save, p);
      const status = await saveScouted(save, p, match);
      players.push({ name: match?.name ?? p.name, status, matched: match != null });
    }
    revalidatePath("/scouting");
    return { ok: true, players };
  } catch (e) {
    console.error("uploadScreenshot", e);
    return { ok: false, message: e instanceof Error ? e.message : "Uitlezen mislukt." };
  }
}

export async function deleteScouted(id: string) {
  await requireOwner();
  const save = await activeSave();
  if (!save || !/^[0-9a-f-]{36}$/.test(id)) return;
  await supabaseAdmin().from("fm_scouted").delete().eq("id", id).eq("save_id", save.id);
  revalidatePath("/scouting");
}
