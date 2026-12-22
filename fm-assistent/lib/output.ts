// Score tegenover wat iemand laat zien: levert hij op het veld wat zijn attributen beloven?
type Stats = { minutes: number; goals: number; assists: number; xg: number; npxg: number; xa: number; rating: number | null; conceded: number; xg_prevented: number };

export const MIN_MINUTES = 450; // vijf hele wedstrijden; daaronder is het toeval

const n1 = (x: number) => x.toFixed(1).replace(".", ",");

/** Zinnen in gewone taal; leeg als er te weinig gespeeld is. */
export function output(s: Stats | null, keeper: boolean, squadRating: number | null): string[] {
  if (!s || s.minutes < MIN_MINUTES) return [];
  const out: string[] = [];
  if (keeper) {
    if (Math.abs(s.xg_prevented) >= 1) out.push(s.xg_prevented > 0 ? `Hield ${n1(s.xg_prevented)} doelpunten meer tegen dan verwacht.` : `Liet ${n1(-s.xg_prevented)} doelpunten meer door dan verwacht.`);
  } else {
    const d = s.goals - s.xg;
    if (s.goals + s.xg >= 2) {
      out.push(d >= 1.5 ? `Scoorde ${s.goals} keer uit ${n1(s.xg)} xG. Dat houdt bijna niemand vol, reken op minder.`
        : d <= -1.5 ? `Scoorde ${s.goals} keer uit ${n1(s.xg)} xG. Hij krijgt de kansen wel, de goals komen waarschijnlijk nog.`
        : `Scoorde ${s.goals} keer uit ${n1(s.xg)} xG, zoals je mag verwachten.`);
    }
    if (s.xa >= 1.5 && s.assists <= s.xa - 1.5) out.push(`Gaf ${s.assists} assists bij ${n1(s.xa)} xA: ploeggenoten laten zijn kansen liggen.`);
  }
  if (s.rating != null && squadRating != null && Math.abs(s.rating - squadRating) >= 0.15) {
    out.push(`Gemiddeld cijfer ${s.rating.toFixed(2).replace(".", ",")}, ${s.rating > squadRating ? "boven" : "onder"} het gemiddelde van je selectie (${squadRating.toFixed(2).replace(".", ",")}).`);
  }
  return out;
}
