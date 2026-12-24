"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SAVE_COOKIE, activeSave, listSaves, loadClubState, type Settings } from "@/lib/fm";
import { isFocus } from "@/lib/potential";
import { isStep } from "@/lib/set-pieces";
import { roleOptions } from "@/lib/tactic";
import { execFile, spawn } from "node:child_process";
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

/** Zet de site en de sync uit via stop-fm.ps1. Alleen lokaal. */
export async function stopApp(): Promise<{ ok: boolean; message: string }> {
  await requireOwner();
  if (!localMode()) return { ok: false, message: "kan alleen op je eigen pc" };
  if (syncing) return { ok: false, message: "er loopt nog een sync, wacht tot die klaar is" };
  // Via "start" staat het script los van deze server; anders zou het zichzelf mee afsluiten.
  // De seconde wachttijd geeft de browser tijd om dit antwoord te ontvangen.
  const args = ["/c", "start", "", "conhost.exe", "--headless", "powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "Start-Sleep 1; ./stop-fm.ps1 -Quiet"];
  try {
    // Zonder stdio "ignore" houdt het script de uitvoer open en komt er nooit een antwoord.
    await new Promise<void>((resolve, reject) => {
      const p = spawn("cmd.exe", args, { cwd: process.cwd(), stdio: "ignore", windowsHide: true });
      p.on("error", reject);
      p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`stopscript gaf code ${code}`))));
    });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
  return { ok: true, message: "Gestopt" };
}

export async function chooseSave(id: string) {
  await requireOwner();
  const saves = await listSaves();
  if (!saves.some((s) => s.id === id)) return;
  (await cookies()).set(SAVE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365, path: "/" });
  revalidatePath("/", "layout");
}

async function saveSettings(id: string, settings: Settings) {
  const { error } = await supabaseAdmin().from("fm_saves").update({ settings }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Tactiek, focus of vergelijkingscompetitie opslaan bij de save. Leeg = automatisch. */
export async function setSetting(key: "tactic" | "focus" | "competition_id", value: string) {
  await requireOwner();
  const save = await activeSave();
  if (!save) return;
  const settings = { ...save.settings };
  if (value === "") {
    delete settings[key];
  } else if (key === "tactic") {
    if (!(await loadClubState(save)).tactics.some((t) => t.name === value)) return;
    settings.tactic = value;
  } else if (key === "focus") {
    if (!isFocus(value)) return;
    settings.focus = value;
  } else {
    const id = Number(value);
    if (!Number.isInteger(id)) return;
    settings.competition_id = id;
  }
  await saveSettings(save.id, settings);
}

/** Rol van een plek zelf kiezen, voor als de save hem niet prijsgeeft. Leeg = terug naar de save. */
export async function setRole(tacticName: string, n: number, role: string) {
  await requireOwner();
  const save = await activeSave();
  if (!save) return;
  const slot = (await loadClubState(save)).tactics.find((t) => t.name === tacticName)?.slots.find((s) => s.n === n);
  if (!slot || (role && !roleOptions(slot.ip ?? "MC").includes(role))) return;
  const own = { ...save.settings.roles?.[tacticName] };
  if (role) own[n] = role;
  else delete own[n];
  await saveSettings(save.id, { ...save.settings, roles: { ...save.settings.roles, [tacticName]: own } });
}

/** Stap van standaardsituaties afvinken of weer openzetten. */
export async function setSetPieceStep(step: string, done: boolean) {
  await requireOwner();
  const save = await activeSave();
  if (!save || !isStep(step)) return;
  const steps = new Set(save.settings.setPieces ?? []);
  if (done) steps.add(step);
  else steps.delete(step);
  await saveSettings(save.id, { ...save.settings, setPieces: [...steps] });
}

/** Transferplan: wie gaat (uid's van eigen spelers) en wie komt (id's van gescoute spelers). */
export async function setPlan(out: number[], inn: string[]) {
  await requireOwner();
  const save = await activeSave();
  if (!save) return;
  const clean = {
    out: out.filter(Number.isInteger).slice(0, 40),
    in: inn.filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 40),
  };
  await saveSettings(save.id, { ...save.settings, plan: clean });
}
