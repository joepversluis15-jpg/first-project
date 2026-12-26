// Wie moet je als eerste vervangen? Per plek in je tactiek jouw speler nu en over drie jaar, tegenover de top van je competitie.
import { FOCUS, type Focus } from "./potential.ts";

export type Mode = "samen" | "nu" | "later";
export type Tone = "goed" | "let" | "slecht";

/** Doelsaldo per seizoen dat je mist tegenover de beste 25% op die plek. Niemand telt als een score van 1. */
export function shortfall(now: number | null, later: number | null, top: number, impact: number, focus: Focus): Record<Mode, number> {
  const miss = (s: number | null) => Math.max(0, top - (s ?? 1)) * impact;
  const w = FOCUS[focus].future;
  return { nu: miss(now), later: miss(later), samen: miss(now) * (1 - w) + miss(later) * w };
}

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** Zijn plek tussen de basisspelers op die positie in je competitie. */
export function level(pct: number | null): { text: string; tone: Tone } {
  if (pct == null) return { text: "", tone: "goed" };
  const p = Math.round(pct);
  return p >= 50 ? { text: `beter dan ${p}%`, tone: "goed" } : { text: `zwakker dan ${100 - p}%`, tone: p < 25 ? "slecht" : "let" };
}

/** In een paar woorden waarom deze plek aandacht vraagt, of niet. */
export function why(x: { today: string | null; now: number | null; later: number | null; pct: number | null; loanUntil: string | null; onLoan: boolean; contractEnd: string | null; leaves: boolean }): { text: string; tone: Tone } {
  if (x.now == null) return { text: "niemand op deze plek", tone: "slecht" };
  if (x.onLoan) return { text: x.loanUntil ? `huurling tot ${month(x.loanUntil)}` : "huurling, gaat weer weg", tone: "slecht" };
  const own = level(x.pct);
  const extra = [
    x.leaves && x.contractEnd ? `contract tot ${month(x.contractEnd)}` : null,
    x.later != null && x.later <= x.now - 0.3 ? "wordt minder" : null,
  ].filter((t) => t != null);
  return { text: [own.text, ...extra].filter(Boolean).join(", "), tone: extra.length && own.tone === "goed" ? "let" : own.tone };
}

/** Loopt zijn contract binnen een jaar af? */
export const endsSoon = (contractEnd: string | null, today: string | null) =>
  !!contractEnd && !!today && Date.parse(contractEnd) - Date.parse(today) < 366 * 864e5;
