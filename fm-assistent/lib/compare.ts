// Eigen speler (exacte attributen uit de save) tegenover een gescoute speler (bereik uit scoutingrapport).
import { WEIGHTS, groupsForPositions, impactWeight, rangeScore, type Group } from "./scoring.ts";

export type Range = { min: number; max: number };
/** Wie is beter: zeker eigen, zeker scout, gelijk, of het bereik van de scout overlapt (onzeker). */
export type Verdict = "eigen" | "scout" | "gelijk" | "onzeker" | "onbekend";

export function verdict(own: number | null | undefined, scout: Range | null | undefined): Verdict {
  if (own == null || scout == null) return "onbekend";
  if (scout.min > own) return "scout";
  if (scout.max < own) return "eigen";
  if (scout.min === own && scout.max === own) return "gelijk";
  return "onzeker";
}

export type AttrLine = { key: string; weight: number; own: number | null; scout: Range | null; verdict: Verdict };

/** De attributen die voor deze groep tellen, zwaarste eerst. */
export function attrLines(group: Group, own: Record<string, number> | null, scout: Record<string, Range>): AttrLine[] {
  return Object.entries(WEIGHTS[group])
    .sort((a, b) => b[1] - a[1])
    .map(([key, weight]) => {
      const o = own?.[key] ?? null;
      const s = scout[key] ?? null;
      return { key, weight, own: o, scout: s, verdict: verdict(o, s) };
    });
}

export type ScoreRange = { low: number; mid: number; high: number };

/** Doelsaldo per seizoen als de gescoute speler jouw speler op deze positie vervangt (bereik). */
export function gdDiff(group: Group, own: number, scout: ScoreRange): ScoreRange {
  const w = impactWeight(group);
  const r = (x: number) => Math.round((x - own) * w * 100) / 100;
  return { low: r(scout.low), mid: r(scout.mid), high: r(scout.high) };
}

export type Candidate = { uid: number; codes: string[]; attributes: Record<string, Range> };

/**
 * Gescoute spelers die deze positie van nature spelen en van wie de middenscore hoger is dan jouw
 * speler. Spelers met te weinig bekende attributen (rangeScore null) vallen af. Hoogste eerst.
 */
export function alternatives<T extends Candidate>(group: Group, ownScore: number, cands: T[], max = 10) {
  return cands
    .filter((c) => groupsForPositions(c.codes).includes(group))
    .map((c) => ({ c, r: rangeScore(c.attributes, group) }))
    .filter((x): x is { c: T; r: NonNullable<typeof x.r> } => x.r != null && x.r.mid > ownScore)
    .sort((a, b) => b.r.mid - a.r.mid)
    .slice(0, max)
    .map(({ c, r }) => ({ ...c, score: r, gd: gdDiff(group, ownScore, r) }));
}
