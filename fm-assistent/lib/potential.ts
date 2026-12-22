// Potentie: wat wordt deze speler over een paar seizoenen? En één cijfer dat nu en later combineert.
//
// De groei per jaar is gemeten in Joeps eigen save (Leicester, 53 spelers, juli 2028 - september 2029).
// PA is het plafond, geen belofte: de meeste spelers halen hem niet.

export const HORIZON = 3; // seizoenen vooruit

const GROWTH: [maxAge: number, caPerYear: number][] = [[17, 13], [19, 7.4], [21, 6.5], [24, 4.7], [28, 1.7]];
// Dezelfde meting: 1 CA erbij gaf 0,05-0,09 punt op Pace, Acceleration, Stamina en Anticipation.
const SCORE_PER_CA = 0.065;
// Schatting, niet gemeten: fysiek loopt terug vanaf ongeveer 31.
const DECLINE_FROM = 31;
const DECLINE_PER_YEAR = 0.3;
// Schatting: één ster verschil tussen huidige en potentiële ability is ongeveer 20 CA.
const CA_PER_STAR = 20;

const round1 = (x: number) => Math.round(x * 100) / 100;

export function projectCa(ca: number, pa: number, age: number, years = HORIZON): number {
  let out = ca;
  for (let y = 0; y < years; y++) out += GROWTH.find(([max]) => age + y <= max)?.[1] ?? 0;
  return Math.round(Math.max(ca, Math.min(pa, out)));
}

/** Score over drie seizoenen. */
export function futureScore(score: number, ca: number, pa: number, age: number, years = HORIZON): number {
  const growth = (projectCa(ca, pa, age, years) - ca) * SCORE_PER_CA;
  const old = Math.max(0, age + years - Math.max(age, DECLINE_FROM)) * DECLINE_PER_YEAR;
  return round1(Math.min(20, Math.max(1, score + growth - old)));
}

/** Voor een gescoute speler: alleen de sterren die je scouts zien, nooit de echte PA. */
export function futureFromStars(score: number, caStars: number | null, paStars: number | null, age: number | null): number | null {
  if (caStars == null || paStars == null || age == null) return null;
  return futureScore(score, 0, Math.max(0, paStars - caStars) * CA_PER_STAR, age);
}

export type Focus = "nu" | "balans" | "toekomst";
export const FOCUS: Record<Focus, { label: string; future: number }> = {
  nu: { label: "Nu", future: 0 },
  balans: { label: "Balans", future: 0.35 },
  toekomst: { label: "Toekomst", future: 0.65 },
};
export const isFocus = (x: unknown): x is Focus => typeof x === "string" && x in FOCUS;

/** Eén cijfer uit nu en later. Zonder bekende potentie telt alleen nu. */
export const blend = (now: number, future: number | null, focus: Focus) =>
  future == null ? now : round1(now * (1 - FOCUS[focus].future) + future * FOCUS[focus].future);
