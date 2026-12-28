"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { activeSave } from "@/lib/fm";
import { SLOT_GROUP } from "@/lib/scoring";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { candidateByUid, extractScreenshot, latestSync, matchPlayer, reviewSchema, saveScouted, starRowsSchema, tableSchema, type Candidate, type ExtractedPlayer } from "@/lib/scouting";

export type Review = ExtractedPlayer & { match: Candidate | null };
export type ReadResult = { ok: true; players: Review[] } | { ok: false; message: string };

const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** Stap 1: leest een screenshot uit. Slaat nog niets op. */
export async function readScreenshot(formData: FormData): Promise<ReadResult> {
  await requireOwner();
  const save = await activeSave();
  if (!save) return { ok: false, message: "Geen save gevonden." };
  // Eén afbeelding, of een lange lijst in stukken.
  const files = formData.getAll("image").filter((f) => f instanceof File);
  if (!files.length || files.length > 9 || files.some((f) => !TYPES.has(f.type) || f.type !== files[0].type)) return { ok: false, message: "Alleen PNG, JPEG of WebP." };
  if (files.reduce((s, f) => s + f.size, 0) > 4 * 1024 * 1024) return { ok: false, message: "Afbeelding is groter dan 4 MB." };
  try {
    const rows = starRowsSchema.parse(JSON.parse(String(formData.get("stars") ?? "[]")));
    const table = tableSchema.parse(JSON.parse(String(formData.get("table") ?? "null")));
    const heads = formData.get("heads");
    if (table && (!(heads instanceof File) || heads.type !== "image/jpeg" || heads.size > 1024 * 1024)) return { ok: false, message: "De kopregel van de lijst ontbreekt." };
    const list = table && heads instanceof File ? { table, heads: new Uint8Array(await heads.arrayBuffer()) } : null;
    const extracted = await extractScreenshot(await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer()))), files[0].type, rows, list);
    if (table && extracted.length && extracted.every((p) => !p.attributes.length)) return { ok: false, message: "De kolomkoppen van deze lijst zijn niet te lezen. Maak de screenshot opnieuw, met de kopregel erop." };
    const now = await latestSync(save);
    return { ok: true, players: await Promise.all(extracted.map(async (p) => ({ ...p, match: await matchPlayer(now, p) }))) };
  } catch (e) {
    console.error("readScreenshot", e);
    return { ok: false, message: e instanceof Error ? e.message : "Uitlezen mislukt." };
  }
}

/** Zoekt een speler opnieuw op nadat je zijn naam hebt verbeterd. */
export async function findPlayer(p: ExtractedPlayer): Promise<Candidate | null> {
  await requireOwner();
  const save = await activeSave();
  if (!save || typeof p?.name !== "string") return null;
  return matchPlayer(save, { ...p, name: p.name.slice(0, 80) });
}

/** `own`: hij speelt al bij jouw club en staat dus bij Selectie, niet bij Scouting. */
export type Saved = { id: string; name: string; own: boolean };

/** Stap 2: slaat op wat je hebt gecontroleerd. */
export async function saveReviewed(input: unknown): Promise<{ ok: true; saved: Saved[] } | { ok: false; message: string }> {
  await requireOwner();
  const save = await activeSave();
  if (!save) return { ok: false, message: "Geen save gevonden." };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Er staat een ongeldige waarde in. Attributen zijn 1 tot 20." };
  const saved: Saved[] = [];
  try {
    for (const { match_uid, ...p } of parsed.data) {
      const match = match_uid != null ? await candidateByUid(save, match_uid) : null;
      saved.push({ id: await saveScouted(save, p, match), name: match?.name ?? p.name, own: match?.club_uid != null && match.club_uid === save.managed_club_uid });
    }
  } catch (e) {
    console.error("saveReviewed", e);
    return { ok: false, message: e instanceof Error ? e.message : "Opslaan mislukt." };
  }
  revalidatePath("/", "layout");
  return { ok: true, saved };
}

const ID = /^[0-9a-f-]{36}$/;
const stars = (x: unknown) => (typeof x === "number" && x >= 0 && x <= 5 ? Math.round(x * 2) / 2 : null);

/** Shortlist, notitie of sterren van een gescoute speler aanpassen. */
export async function updateScouted(id: string, change: { shortlist?: boolean; note?: string; ca_stars?: number | null; pa_stars?: number | null }) {
  await requireOwner();
  const save = await activeSave();
  if (!save || !ID.test(id)) return;
  const row: Record<string, unknown> = {};
  if (change.shortlist !== undefined) row.shortlist = change.shortlist === true;
  if (change.note !== undefined) row.my_note = String(change.note).slice(0, 500) || null;
  if (change.ca_stars !== undefined) row.ca_stars = stars(change.ca_stars);
  if (change.pa_stars !== undefined) row.pa_stars = stars(change.pa_stars);
  if (!Object.keys(row).length) return;
  const { error } = await supabaseAdmin().from("fm_scouted").update(row).eq("id", id).eq("save_id", save.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

// Net verwijderde rijen, voor "Ongedaan maken". Alleen in het geheugen: na een herstart zijn ze echt weg.
const removed = new Map<string, Record<string, unknown>>();

const validIds = (ids: unknown): ids is string[] => Array.isArray(ids) && ids.length > 0 && ids.length <= 200 && ids.every((id) => typeof id === "string" && ID.test(id));

export async function deleteScouted(ids: string[]): Promise<{ ok: boolean }> {
  await requireOwner();
  const save = await activeSave();
  if (!save || !validIds(ids)) return { ok: false };
  const { data, error } = await supabaseAdmin().from("fm_scouted").delete().in("id", ids).eq("save_id", save.id).select();
  if (error) {
    console.error("deleteScouted", error);
    return { ok: false };
  }
  for (const row of data ?? []) removed.set(row.id, row);
  while (removed.size > 500) removed.delete(removed.keys().next().value!);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Zet net verwijderde spelers terug, met notitie, sterren en shortlist. */
export async function restoreScouted(ids: string[]): Promise<{ ok: boolean }> {
  await requireOwner();
  const save = await activeSave();
  if (!save || !validIds(ids)) return { ok: false };
  const rows = ids.flatMap((id) => { const row = removed.get(id); return row?.save_id === save.id ? [row] : []; });
  if (rows.length !== ids.length) return { ok: false };
  const { error } = await supabaseAdmin().from("fm_scouted").insert(rows);
  if (error) {
    console.error("restoreScouted", error);
    return { ok: false };
  }
  for (const id of ids) removed.delete(id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Haalt spelers van één plek af (of zet ze daar terug). Op hun andere posities blijven ze staan. */
export async function setPlaces(items: { id: string; slot: string }[], hidden: boolean): Promise<{ ok: boolean }> {
  await requireOwner();
  const save = await activeSave();
  if (!save || !Array.isArray(items) || !validIds(items.map((x) => x?.id)) || !items.every((x) => Object.hasOwn(SLOT_GROUP, x.slot))) return { ok: false };
  const db = supabaseAdmin();
  const { data, error } = await db.from("fm_scouted").select("id,extra").in("id", items.map((x) => x.id)).eq("save_id", save.id);
  if (error) {
    console.error("setPlaces", error);
    return { ok: false };
  }
  const results = await Promise.all((data as { id: string; extra: { hidden?: string[] } | null }[]).map((row) => {
    const slots = new Set(row.extra?.hidden ?? []);
    for (const x of items) if (x.id === row.id) { if (hidden) slots.add(x.slot); else slots.delete(x.slot); }
    return db.from("fm_scouted").update({ extra: { ...row.extra, hidden: [...slots] } }).eq("id", row.id).eq("save_id", save.id);
  }));
  const failed = results.find((r) => r.error);
  if (failed) console.error("setPlaces", failed.error);
  revalidatePath("/", "layout");
  return { ok: !failed };
}
