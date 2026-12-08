// Data voor de grafieken: eigen spelers (exact, uit de save) en gescoute spelers (bereik).
import { groupScore, groupsForPositions, rangeScore, type Group } from "./scoring.ts";

export type Range = { min: number; max: number };
export type Metric = "score" | "snelheid";

/** Eén punt: x is de waarde (bij een bereik het midden), lo/hi de randen. */
export type Point = { uid: number; name: string; club: string | null; own: boolean; group: Group; x: number; lo: number; hi: number };

export type OwnIn = { uid: number; name: string; club_name: string | null; natural_positions: string[] | null; attributes: Record<string, number> | null };
export type ScoutIn = { uid: number; name: string; club: string | null; codes: string[]; attributes: Record<string, Range> };

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Pace + Acceleration; bij een bereik de som van de randen. Null als een van beide onbekend is. */
function speed(a: Record<string, number | Range> | null): { lo: number; hi: number } | null {
  const p = a?.pace;
  const c = a?.acceleration;
  if (p == null || c == null) return null;
  const lo = (v: number | Range) => (typeof v === "number" ? v : v.min);
  const hi = (v: number | Range) => (typeof v === "number" ? v : v.max);
  return { lo: lo(p) + lo(c), hi: hi(p) + hi(c) };
}

/** Elke speler staat bij elke positiegroep die hij van nature speelt. */
export function stripPoints(own: OwnIn[], scouted: ScoutIn[], metric: Metric): Point[] {
  const out: Point[] = [];
  for (const p of own) {
    for (const g of groupsForPositions(p.natural_positions ?? [])) {
      if (metric === "score") {
        const s = groupScore(p.attributes, g);
        if (s != null) out.push({ uid: p.uid, name: p.name, club: p.club_name, own: true, group: g, x: s, lo: s, hi: s });
      } else {
        const s = speed(p.attributes);
        if (s) out.push({ uid: p.uid, name: p.name, club: p.club_name, own: true, group: g, x: s.lo, lo: s.lo, hi: s.hi });
      }
    }
  }
  for (const p of scouted) {
    for (const g of groupsForPositions(p.codes)) {
      if (metric === "score") {
        const r = rangeScore(p.attributes, g);
        if (r) out.push({ uid: p.uid, name: p.name, club: p.club, own: false, group: g, x: r.mid, lo: r.low, hi: r.high });
      } else {
        const s = speed(p.attributes);
        if (s) out.push({ uid: p.uid, name: p.name, club: p.club, own: false, group: g, x: r2((s.lo + s.hi) / 2), lo: s.lo, hi: s.hi });
      }
    }
  }
  return out;
}

export type WagePoint = Point & { wage: number };

/** Score op één positie tegenover salaris (per week); alleen spelers met een bekend salaris > 0. */
export function wagePoints(points: Point[], wages: Map<number, number | null>, group: Group): WagePoint[] {
  return points
    .filter((p) => p.group === group)
    .flatMap((p) => {
      const w = wages.get(p.uid);
      return w != null && w > 0 ? [{ ...p, wage: w }] : [];
    });
}

/**
 * Trendlijn score = a + b * log10(salaris), kleinste kwadraten, met correlatie r. Null bij minder dan
 * 5 spelers of zonder spreiding in salaris: dan zegt een lijn niets.
 */
export function wageTrend(points: { wage: number; x: number }[]): { a: number; b: number; r: number; n: number } | null {
  const n = points.length;
  if (n < 5) return null;
  const xs = points.map((p) => Math.log10(p.wage));
  const ys = points.map((p) => p.x);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b, r: syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy), n };
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
