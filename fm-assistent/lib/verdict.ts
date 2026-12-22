// Oordeel in woorden over een gescoute speler, en bedragen uit schermteksten.
import { FOCUS, blend, type Focus } from "./potential.ts";

export type Verdict = { label: string; tone: "goed" | "neutraal" | "slecht"; diff: number };

type Level = { now: number; future: number | null };

/**
 * Vergelijkt met jouw basisspeler op dezelfde rol, volgens je focus. Zonder bekende potentie vergelijken we
 * alleen nu, anders zou jouw speler punten krijgen voor groei die we bij de ander niet kennen.
 */
export function verdict(scout: Level, starter: Level | null, reserve: number | null, focus: Focus): Verdict {
  if (!starter) return { label: "Vult een gat", tone: "goed", diff: 0 };
  const known = scout.future != null;
  const total = (x: Level) => blend(x.now, known ? x.future : null, focus);
  const diff = Math.round((total(scout) - total(starter)) * 100) / 100;
  if (diff >= 1) return { label: "Grote versterking", tone: "goed", diff };
  if (diff >= 0.3) return { label: "Versterking", tone: "goed", diff };
  if (known && FOCUS[focus].future > 0 && scout.future! - starter.future! >= 0.3) return { label: "Talent voor later", tone: "goed", diff };
  if (diff > -0.3) return { label: "Zelfde niveau", tone: "neutraal", diff };
  if (reserve == null || scout.now >= reserve + 0.3) return { label: "Betere reserve", tone: "neutraal", diff };
  return { label: "Geen verbetering", tone: "slecht", diff };
}

/** Ponden, euro's of dollars; een onleesbaar valutateken uit FM is een pond. */
export const cleanMoney = (t: string | null | undefined): string | null =>
  t ? t.replace(/[\u0000-\u001f\u2370\ufffd#]/g, "£").trim() || null : null;

// Benadering, alleen voor het sorteren en het transferplan.
const TO_GBP: Record<string, number> = { "€": 0.86, $: 0.78 };

/** "£12.5M - £15.5M" -> 15.500.000: van een bereik de bovenkant, om niet te laag te rekenen. */
export function parseMoney(text: string | null | undefined): number | null {
  const t = cleanMoney(text);
  if (!t) return null;
  const all = [...t.matchAll(/([€$£]?)\s*(\d+(?:[.,]\d+)*)\s*([KMB]?)/gi)].map(([, cur, num, unit]) => {
    const n = unit ? Number(num.replace(",", ".")) : Number(num.replace(/[.,]/g, ""));
    return n * ({ K: 1e3, M: 1e6, B: 1e9 }[unit.toUpperCase()] ?? 1) * (TO_GBP[cur] ?? 1);
  });
  return all.length ? Math.round(Math.max(...all)) : null;
}
