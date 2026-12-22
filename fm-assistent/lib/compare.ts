// Twee spelers naast elkaar op één rol. Eigen spelers hebben exacte waarden, gescoute soms een bereik.
import { impactWeight, roleWeights, type Group } from "./scoring.ts";

export type Range = { min: number; max: number };
/** Wie is beter: zeker a, zeker b, gelijk, of het bereik overlapt (onzeker). */
export type Better = "a" | "b" | "gelijk" | "onzeker" | "onbekend";

export function better(a: Range | null | undefined, b: Range | null | undefined): Better {
  if (!a || !b) return "onbekend";
  if (a.min > b.max) return "a";
  if (b.min > a.max) return "b";
  if (a.min === a.max && b.min === b.max) return "gelijk";
  return "onzeker";
}

export const exact = (attrs: Record<string, number> | null): Record<string, Range> =>
  Object.fromEntries(Object.entries(attrs ?? {}).map(([k, v]) => [k, { min: v, max: v }]));

export type AttrLine = { key: string; weight: number; a: Range | null; b: Range | null; better: Better };

/** De attributen die voor deze rol tellen, zwaarste eerst. */
export function attrLines(group: Group, role: string | null, a: Record<string, Range>, b: Record<string, Range>): AttrLine[] {
  return Object.entries(roleWeights(group, role))
    .sort((x, y) => y[1] - x[1])
    .map(([key, weight]) => ({ key, weight, a: a[key] ?? null, b: b[key] ?? null, better: better(a[key], b[key]) }));
}

export type Level = { low: number; now: number; high: number; future: number | null };

/** Doelsaldo per seizoen als b in plaats van a speelt. */
export const goalDiff = (group: Group, role: string | null, a: Level, b: Level) => (b.now - a.now) * impactWeight(group, role);

/** Conclusie in één zin: wie is nu beter, en wie over drie jaar. */
export function conclusion(a: Level & { name: string }, b: Level & { name: string }): string {
  const side = (d: number) => (Math.abs(d) < 0.3 ? null : d > 0 ? b.name : a.name);
  const now = side(b.now - a.now);
  const unsure = b.low <= a.high && a.low <= b.high && (a.low !== a.high || b.low !== b.high);
  const head = now ? `${now} is nu ${unsure ? "waarschijnlijk " : ""}beter` : "Ze zijn nu ongeveer even goed";
  if (a.future == null || b.future == null) return `${head}. Van ${a.future == null ? a.name : b.name} is de potentie niet bekend.`;
  const later = side(b.future - a.future);
  if (later === now) return now ? `${head}, en blijft dat over drie jaar.` : `${head}, en over drie jaar ook.`;
  return later ? `${head}, maar over drie jaar is ${later} beter.` : `${head}; over drie jaar zijn ze ongeveer gelijk.`;
}
