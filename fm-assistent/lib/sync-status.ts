import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { localMode } from "./local.ts";

export const GAMES_DIR = process.env.FM_GAMES_DIR ?? "C:\\Documents\\Sports Interactive\\Football Manager 27\\games";
// De sync wacht tot FM klaar is met schrijven en leest dan ~1 minuut; daarna mag hij pas achterlopen.
const GRACE_MS = 5 * 60 * 1000;

/** Is de save op schijf nieuwer dan de laatste sync (plus wachttijd)? */
export function isBehind(savedAt: Date, syncedAt: string | null, now = new Date()): boolean {
  if (now.getTime() - savedAt.getTime() < GRACE_MS) return false;
  if (!syncedAt) return true;
  return savedAt.getTime() > new Date(syncedAt).getTime();
}

/** Tijdstip van de nieuwere, nog niet gesynchroniseerde save; null als alles bij is. Alleen lokaal. */
export async function unsyncedSaveTime(saveName: string, syncedAt: string | null): Promise<Date | null> {
  if (!localMode()) return null;
  try {
    const { mtime } = await stat(path.join(GAMES_DIR, `${saveName}.fm`));
    return isBehind(mtime, syncedAt) ? mtime : null;
  } catch {
    return null; // bestand hernoemd of map anders: geen waarschuwing
  }
}

/** Bestanden met standaardsituaties die al in de map van FM staan; null als de map hier niet te lezen is. */
export async function setPieceFiles(): Promise<string[] | null> {
  if (!localMode()) return null;
  try {
    return (await readdir(path.join(GAMES_DIR, "..", "set pieces"))).filter((f) => /\.fmf$/i.test(f));
  } catch {
    return null;
  }
}

/** Wanneer deze save voor het laatst is opgeslagen (ms), of null als het bestand hier niet staat. */
export async function lastPlayed(saveName: string): Promise<number | null> {
  if (!localMode()) return null;
  try {
    return (await stat(path.join(GAMES_DIR, `${saveName}.fm`))).mtimeMs;
  } catch {
    return null;
  }
}
