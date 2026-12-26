// Wedstrijddag: wat vermoeidheid en gebrek aan ritme vandaag van een score afhalen, en wie er niet mag of kan spelen.
import { SECOND_POSITION, ownScore, type Candidate, type Spot, type XiSlot } from "./scoring.ts";

export type Fixture = { date: string; competition_id: number | null; home: boolean; opponent: string };
export type Injury = { uid: number; back: string; type: string | null };
export type Ban = { uid: number; scope: string; competition_id: number | null };
/** Een belofte aan een speler; `kind` is de naam uit fmsave, of het nummer als die de soort niet kent. */
export type Promised = { uid: number; kind: string; due: string | null };
/** Een onderdeel dat de sync niet kon lezen is null. */
export type Matchday = { fixtures: Fixture[] | null; injuries: Injury[] | null; bans: Ban[] | null; /** ontbreekt bij een sync van voor deze functie */ promises?: Promised[] | null };

// Punten Pace en Acceleration die een speler mist, gemeten door caiograco met één selectie (dus ruw).
// https://fm-arena.com/threads/inside-the-fm27-match-engine-how-it-actually-works.140/
const CONDITION: [number, number][] = [[100, 0], [90, 0.8], [70, 2.7]];
const SHARPNESS: [number, number][] = [[100, 0], [80, 1.3], [60, 2.8]];

/** Rechte lijn tussen de meetpunten; onder het laatste punt loopt hij door. */
function lost(pct: number, points: [number, number][]): number {
  let i = 1;
  while (i < points.length - 1 && pct < points[i][0]) i++;
  const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]];
  return Math.max(0, y1 + ((x1 - pct) * (y2 - y1)) / (x1 - x2));
}

type Fit = { sharpness: number | null; condition: number | null };
/** De save bewaart beide op een schaal tot 10.000. Onbekend telt als fit. */
export const speedLost = (p: Fit) =>
  lost((p.condition ?? 10000) / 100, CONDITION) + lost((p.sharpness ?? 10000) / 100, SHARPNESS);

/** Zijn score op deze plek zoals hij vandaag is. */
export function todayScore(p: Candidate & Fit, spot: Spot): number | null {
  const cost = speedLost(p);
  if (!p.attributes || cost === 0) return ownScore(p, spot);
  const attributes = { ...p.attributes };
  for (const k of ["pace", "acceleration"]) if (attributes[k] != null) attributes[k] = Math.max(1, attributes[k] - cost);
  return ownScore({ ...p, attributes }, spot);
}

export type Absent = { uid: number; reason: string; certain: boolean };

/** Wie de volgende wedstrijd mist. Een schorsing telt alleen zeker mee als hij voor díé competitie geldt. */
export function absentees(m: Matchday | null, match: Fixture | null, today: string): Absent[] {
  if (!m) return [];
  const day = match?.date ?? today;
  const out = new Map<number, Absent>();
  for (const b of m.bans ?? []) {
    const known = b.scope === "competition";
    if (known && b.competition_id !== match?.competition_id) continue;
    out.set(b.uid, { uid: b.uid, reason: known ? "geschorst" : "misschien geschorst, kijk in FM", certain: known });
  }
  for (const i of m.injuries ?? []) {
    if (i.back > day) out.set(i.uid, { uid: i.uid, reason: `geblesseerd${i.type ? ` (${i.type})` : ""}, terug rond ${i.back}`, certain: true });
  }
  return [...out.values()];
}

/** De eerstvolgende wedstrijd vanaf vandaag, en de wedstrijden daarna. */
export const upcoming = (m: Matchday | null, today: string) => (m?.fixtures ?? []).filter((f) => f.date >= today).sort((a, b) => a.date.localeCompare(b.date));

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

type Placed<P> = { player: P; index: number };
/** Wie er tegenover je opstelling in en uit gaat, en wie alleen van plek wisselt. */
export function changes<P extends Candidate>(from: XiSlot<P>[], to: XiSlot<P>[]): { ins: Placed<P>[]; outs: Placed<P>[]; moves: { player: P; from: number; to: number }[] } {
  const at = (xi: XiSlot<P>[]) => new Map(xi.flatMap((x, index) => (x.player ? [[x.player.uid, { player: x.player, index }] as const] : [])));
  const a = at(from), b = at(to);
  return {
    ins: [...b.values()].filter((x) => !a.has(x.player.uid)),
    outs: [...a.values()].filter((x) => !b.has(x.player.uid)),
    moves: [...b.values()].flatMap((x) => { const old = a.get(x.player.uid); return old && old.index !== x.index ? [{ player: x.player, from: old.index, to: x.index }] : []; }),
  };
}

type Phased = Spot & { ip: string; ipSide: string; oop: string; oopSide: string; label: string };
/** Plekken die zonder bal aan de verkeerde kant staan. Quick Pick kan dat ongemerkt veranderen (FM-Arena 448). */
export function crossed<T extends Phased>(spots: T[]): T[] {
  return spots.filter((s) => (SECOND_POSITION[s.slot] === "DC" ? s.oopSide !== "C" : s.ipSide !== "C" && s.oopSide !== "C" && s.ipSide !== s.oopSide));
}
