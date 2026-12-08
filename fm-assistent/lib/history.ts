// Geschiedenis per speler: momentopnamen uit de save (exact) en uit scoutingrapporten (bereik).
import { GROUPS, groupScore, groupsForPositions, rangeScore, type Group } from "./scoring.ts";
import { ATTR_KEYS, GK_ONLY } from "./attributes.ts";

export type Range = { min: number; max: number };
export type AttrValue = number | Range;

export type HistoryRow = {
  source: "save" | "scout";
  in_game_date: string;
  name: string;
  club_name: string | null;
  age: number | null;
  ca: number | null;
  pa: number | null;
  attributes: Record<string, AttrValue>;
};

/** Score per groep: bij de save exact (low = mid = high), bij een scoutingrapport een bereik. */
export type GroupScore = { low: number; mid: number; high: number };

export type Snapshot = HistoryRow & {
  scores: Partial<Record<Group, GroupScore>>;
  /** Verschil met de vorige momentopname, alleen als beide waarden exact zijn. */
  deltas: Record<string, number>;
  scoreDeltas: Partial<Record<Group, number>>;
};

const exact = (v: AttrValue | undefined): number | null =>
  typeof v === "number" ? v : v && v.min === v.max ? v.min : null;

export function scoresFor(row: HistoryRow): Partial<Record<Group, GroupScore>> {
  const out: Partial<Record<Group, GroupScore>> = {};
  for (const g of GROUPS) {
    if (row.source === "save") {
      const s = groupScore(row.attributes as Record<string, number>, g);
      if (s != null) out[g] = { low: s, mid: s, high: s };
    } else {
      const r = rangeScore(row.attributes, g);
      if (r) out[g] = { low: r.low, mid: r.mid, high: r.high };
    }
  }
  return out;
}

/** Oudste eerst. Bij twee bronnen op één datum komt de save voor de scout. */
export function buildTimeline(rows: HistoryRow[]): Snapshot[] {
  const sorted = [...rows].sort((a, b) =>
    a.in_game_date === b.in_game_date ? (a.source === "save" ? -1 : 1) : a.in_game_date < b.in_game_date ? -1 : 1,
  );
  const out: Snapshot[] = [];
  for (const row of sorted) {
    const scores = scoresFor(row);
    const prev = out.at(-1);
    const deltas: Record<string, number> = {};
    const scoreDeltas: Partial<Record<Group, number>> = {};
    if (prev) {
      for (const k of Object.keys(row.attributes)) {
        const a = exact(prev.attributes[k]);
        const b = exact(row.attributes[k]);
        if (a != null && b != null && a !== b) deltas[k] = b - a;
      }
      for (const g of GROUPS) {
        const a = prev.scores[g];
        const b = scores[g];
        // Alleen exacte scores vergelijken: een smaller bereik is geen groei.
        if (a && b && a.low === a.high && b.low === b.high) {
          const d = Math.round((b.mid - a.mid) * 100) / 100;
          if (d !== 0) scoreDeltas[g] = d;
        }
      }
    }
    out.push({ ...row, scores, deltas, scoreDeltas });
  }
  return out;
}

/**
 * Welke groepen tonen: alleen GK voor keepers, anders alle veldgroepen met een score. Keeper = GK
 * bij zijn posities, of (zonder posities) de hoogste score is die van keeper.
 */
export function shownGroups(timeline: Snapshot[], positions: string[] = []): Group[] {
  const last = timeline.at(-1);
  if (!last) return [];
  const own = groupsForPositions(positions);
  const top = (Object.entries(last.scores) as [Group, GroupScore][]).sort((a, b) => b[1].mid - a[1].mid)[0];
  if (own.length ? own.includes("GK") : top?.[0] === "GK") return ["GK"];
  return GROUPS.filter((g) => g !== "GK" && timeline.some((s) => s.scores[g]));
}

/** Beste groep nu, alleen binnen zijn natuurlijke posities (zonder posities: alle getoonde groepen). */
export function bestShownGroup(timeline: Snapshot[], groups: Group[], positions: string[] = []): Group | null {
  const last = timeline.at(-1);
  if (!last) return null;
  const own = groupsForPositions(positions);
  const pool = groups.filter((g) => last.scores[g] && (!own.length || own.includes(g)));
  return pool.reduce<Group | null>((a, g) => (a == null || last.scores[g]!.mid > last.scores[a]!.mid ? g : a), null);
}

/** Attributen in FM-volgorde die in minstens één momentopname voorkomen; keeperattributen alleen bij keepers. */
export function shownAttributes(timeline: Snapshot[], keeper: boolean): string[] {
  return ATTR_KEYS.filter((k) => (keeper || !GK_ONLY.has(k)) && timeline.some((s) => s.attributes[k] != null));
}

export const showValue = (v: AttrValue | undefined): string =>
  v == null ? "–" : typeof v === "number" ? String(v) : v.min === v.max ? String(v.min) : `${v.min}–${v.max}`;
