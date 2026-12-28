// Potentie: wat wordt deze speler over een paar seizoenen? En één cijfer dat nu en later combineert.
//
// De groei per jaar is gemeten in Joeps eigen save (Leicester, 53 spelers, juli 2028 - september 2029).
// PA is het plafond, geen belofte: de meeste spelers halen hem niet.

export const HORIZON = 3; // seizoenen vooruit

const GROWTH: [maxAge: number, caPerYear: number][] = [[17, 13], [19, 7.4], [21, 6.5], [24, 4.7], [28, 1.7]];
// Dezelfde meting: 1 CA erbij gaf 0,05-0,09 punt op Pace, Acceleration, Stamina en Anticipation.
const SCORE_PER_CA = 0.065;
// Uit de code van FM24 (LightningFlik), voor FM27 niet nagemeten: een basisspeler verliest na een mild eerste jaar
// ongeveer 1 punt per jaar op zijn fysieke attributen. Die zijn ongeveer de helft van de score.
const DECLINE_FROM = 31;
const DECLINE_FIRST_YEAR = 0.25;
const DECLINE_PER_YEAR = 0.5;
// Schatting: één ster verschil tussen huidige en potentiële ability is ongeveer 20 CA.
const CA_PER_STAR = 20;

/**
 * Verborgen groeiplafond uit de save (1-5): bij dit deel van zijn PA stopt een speler met groeien. Nagemeten in
 * Joeps save (oktober-november 2029, 27.2.1): van de 4.420 spelers t/m 21 jaar op hun plafond groeide 1%, daaronder 23%.
 */
const TIER_CAP: Record<number, number> = { 1: 0.7, 2: 0.75, 3: 0.85, 4: 0.95, 5: 1 };

/** CA waar hij nu op vastloopt. Zonder bekend plafond (0 of leeg) is dat zijn PA. */
export const ceilingCa = (pa: number, tier?: number | null) => Math.floor(pa * ((tier && TIER_CAP[tier]) || 1) + 1e-9);

/** Zit hij tegen zijn plafond terwijl zijn PA nog duidelijk ruimte laat? Dan helpt alleen een nieuwe worp. */
export const stuck = (ca: number, pa: number, tier?: number | null) => ceilingCa(pa, tier) - ca <= 2 && pa - Math.max(ca, ceilingCa(pa, tier)) >= 5;

/** Hoe ver hij kan groeien en of dat nu lukt. `tag` past in een tabel, `text` legt het uit. */
export type Growth = {
  ca: number; pa: number; expected: number | null;
  /** CA waarop zijn groei nu stopt; leeg als dat onbekend is */
  ceiling: number | null;
  state: "groeit" | "vast" | "nauwelijks" | "klaar"; tag: string; text: string;
  /** zit vast en jij kunt daar met een nieuw contract iets aan doen */
  contract: boolean;
};

export function growthOf({ ca, pa, age, tier, loan }: { ca: number | null; pa: number | null; age: number | null; tier?: number | null; loan: boolean }): Growth | null {
  if (ca == null || pa == null) return null;
  const ceiling = tier ? ceilingCa(pa, tier) : null;
  const expected = age == null ? null : projectCa(ca, pa, age, tier);
  // Wat hij zonder grens zou groeien: op zijn dertigste helpt een nieuw contract niet meer.
  const free = age == null ? null : projectCa(ca, pa, age) - ca;
  const stop = Math.max(ca, Math.min(pa, ceiling ?? pa));
  const out = (state: Growth["state"], tag: string, text: string, contract = false): Growth => ({ ca, pa, expected, ceiling, state, tag, text, contract });
  if (pa - ca <= 2) return out("klaar", "op max", "Hij is zo goed als hij ooit wordt.");
  if (free != null && free < 1) return out("nauwelijks", "stopt", `Hij is op een leeftijd waarop spelers bijna niet meer groeien. Zijn maximum van ${pa} haalt hij waarschijnlijk niet.`);
  if (stuck(ca, pa, tier)) {
    return out("vast", "zit vast", `Hij kan ooit ${pa} halen, maar FM laat hem nu niet verder groeien dan ${stop}. ${loan ? "Als huurling kun jij daar niets aan doen." : `Een nieuw contract kan die grens verschuiven${free != null ? `: dan is er ruimte voor ongeveer +${free} in drie jaar` : ""}.`}`, !loan);
  }
  const gain = expected != null ? expected - ca : null;
  if (gain === 0) return out("klaar", "bijna max", `Hij zit ${pa - ca} onder zijn maximum van ${pa} en groeit nu niet verder. Dat scheelt weinig.`);
  return out("groeit", gain != null ? `+${gain}` : "groeit", `Hij groeit naar verwachting van ${ca} naar ${expected ?? "?"} in drie jaar. ${stop < pa ? `Voorlopig stopt hij bij ${stop}, zijn maximum ooit is ${pa}.` : `Zijn maximum is ${pa}.`}`);
}

type Character = { professionalism?: number | null; ambition?: number | null; determination?: number | null; injury_proneness?: number | null; strength?: number | null };

/** Leeftijd waarop zijn fysieke attributen gaan zakken (FM24-regels). Onbekend karakter: 31. */
export function declineAge(c: Character | null | undefined, keeper = false): number {
  const { professionalism: pro, ambition: amb, determination: det, injury_proneness: injury, strength } = c ?? {};
  if (pro == null || amb == null || det == null) return keeper ? 32 : DECLINE_FROM;
  let age = DECLINE_FROM;
  if (keeper || pro >= 16 || det >= 16 || (pro >= 14 && det >= 14)) age = 32;
  else if (amb < 5 || (pro < 6 && det < 6)) age = 29;
  else if (amb < 7 || (pro < 8 && det < 8)) age = 30;
  if (injury != null && injury >= 10) age -= injury >= 20 ? 2 : 1;
  if (strength != null && strength >= 18) age += 1;
  return age;
}

/** Wat we van een eigen speler extra weten. Bij een gescoute speler blijft dit leeg. */
export type Known = { tier?: number | null; declineFrom?: number };

const round1 = (x: number) => Math.round(x * 100) / 100;

export function projectCa(ca: number, pa: number, age: number, tier?: number | null): number {
  let out = ca;
  for (let y = 0; y < HORIZON; y++) out += GROWTH.find(([max]) => age + y <= max)?.[1] ?? 0;
  return Math.round(Math.max(ca, Math.min(ceilingCa(pa, tier), out)));
}

/** Score over drie seizoenen. */
export function futureScore(score: number, ca: number, pa: number, age: number, { tier, declineFrom = DECLINE_FROM }: Known = {}): number {
  const growth = (projectCa(ca, pa, age, tier) - ca) * SCORE_PER_CA;
  let old = 0;
  for (let y = age; y < age + HORIZON; y++) if (y >= declineFrom) old += y === declineFrom ? DECLINE_FIRST_YEAR : DECLINE_PER_YEAR;
  return round1(Math.min(20, Math.max(1, score + growth - old)));
}

/** `ability` is de echte CA en PA uit de save: alleen om mee te rekenen, nooit tonen of naar de browser sturen. */
export type Scouted = { currentAge: number | null; ca_stars: number | null; pa_stars: number | null; ability: { ca: number; pa: number } | null };

/** Score van een gescoute speler over drie seizoenen: met zijn echte CA en PA, en alleen als die onbekend zijn met de sterren. */
export function scoutFuture(score: number, { currentAge: age, ability, ca_stars, pa_stars }: Scouted): number | null {
  if (age == null) return null;
  if (ability) return futureScore(score, ability.ca, ability.pa, age);
  if (ca_stars == null || pa_stars == null) return null;
  return futureScore(score, 0, Math.max(0, pa_stars - ca_stars) * CA_PER_STAR, age);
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
