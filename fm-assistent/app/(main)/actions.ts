"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FORMATIONS } from "@/lib/scoring";
import { SAVE_COOKIE, activeSave, listSaves } from "@/lib/fm";
import { execFile } from "node:child_process";
import path from "node:path";
import { localMode } from "@/lib/local";
import { GAMES_DIR } from "@/lib/sync-status";

let syncing = false;

/** Leest de actieve save nu in en zet hem in Supabase (draait sync/fm_sync.py). Alleen lokaal. */
export async function syncNow(): Promise<{ ok: boolean; message: string }> {
  await requireOwner();
  if (!localMode()) return { ok: false, message: "kan alleen op je eigen pc" };
  if (syncing) return { ok: false, message: "er loopt al een sync" };
  const save = await activeSave();
  const args = ["run", "fm_sync.py", "once"];
  if (save) args.push(path.join(GAMES_DIR, `${save.name}.fm`)); // zonder save: alle carrières
  syncing = true;
  try {
    await new Promise<void>((resolve, reject) =>
      execFile("uv", args, { cwd: path.join(process.cwd(), "sync"), timeout: 10 * 60 * 1000, windowsHide: true },
        (err, _out, stderr) => {
          if (!err) return resolve();
          const last = stderr.trim().split(/\r?\n/).pop();
          reject(new Error(last || err.message));
        }),
    );
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  } finally {
    syncing = false;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Bijgewerkt" };
}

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
