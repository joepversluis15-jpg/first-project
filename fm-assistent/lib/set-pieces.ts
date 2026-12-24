// Standaardsituaties: welke set per situatie, en wie van je spelers waar het best past.

export type Pack = "A15" | "ZaZ" | "Purity";
export type Situation = { id: string; label: string; fm: string; attack: boolean; pack: Pack; goals: number };

export const SOURCE = "https://fm-arena.com/threads/purity-set-pieces-v1.576/";
/** Purity (FM-Arena, 5 december 2026) koos per situatie de beste van drie sets. goals = doelsaldo per seizoen uit die situatie. */
export const SITUATIONS: Situation[] = [
  { id: "corner-aanval", label: "Corner", fm: "Corners, Attacking", attack: true, pack: "A15", goals: 9.11 },
  { id: "ingooi-aanval", label: "Ingooi bij hun doel (Work Into Box)", fm: "Throw-Ins, Attacking", attack: true, pack: "A15", goals: 3.37 },
  { id: "wijd-aanval", label: "Vrije trap vanaf de zijkant", fm: "Free Kicks, Wide, Attacking", attack: true, pack: "Purity", goals: 1.41 },
  { id: "direct-aanval", label: "Directe vrije trap", fm: "Free Kicks, Shooting Range, Attacking", attack: true, pack: "A15", goals: 0.73 },
  { id: "diep-aanval", label: "Vrije trap van ver", fm: "Free Kicks, Deep, Attacking", attack: true, pack: "Purity", goals: 0.67 },
  { id: "diep-verdedig", label: "Vrije trap van ver", fm: "Free Kicks, Deep, Defending", attack: false, pack: "Purity", goals: 0.31 },
  { id: "wijd-verdedig", label: "Vrije trap vanaf de zijkant", fm: "Free Kicks, Wide, Defending", attack: false, pack: "A15", goals: -0.97 },
  { id: "ingooi-verdedig", label: "Verre ingooi", fm: "Throw-Ins, Defending", attack: false, pack: "ZaZ", goals: -1.01 },
  { id: "direct-verdedig", label: "Directe vrije trap", fm: "Free Kicks, Shooting Range, Defending", attack: false, pack: "Purity", goals: -1.07 },
  { id: "corner-verdedig", label: "Corner", fm: "Corners, Defending", attack: false, pack: "ZaZ", goals: -2.6 },
];

export const FILES: { id: "best" | Pack; name: string; match: RegExp; url: string }[] = [
  { id: "best", name: "Best_of_Set_Pieces", match: /best.?of.?set/i, url: SOURCE },
  { id: "A15", name: "Knap A15", match: /a15/i, url: "https://fmportugal.net/en/taticas-knap-fm27/" },
  { id: "ZaZ", name: "ZaZ 1.0", match: /zaz/i, url: "https://fm-arena.com/threads/set-pieces.61/" },
  { id: "Purity", name: "Purity v1", match: /purity/i, url: SOURCE },
];
export const present = (files: string[]) => new Set(FILES.filter((f) => files.some((n) => f.match.test(n))).map((f) => f.id));

export type Job = "corner" | "vrij" | "penalty" | "ingooi" | "koppen" | "loeren" | "maken" | "terug" | "verdedigen" | "volgen" | "counter";
/**
 * Gewichten per taak, samen 1. Welke attributen tellen komt van FMPortugal en de omschrijving in FM; de verdeling is
 * mijn eigen schatting, want er is geen test per attribuut. Jumping Reach bevat de lengte al.
 */
export const JOBS: Record<Job, { label: string; fm?: string; weights: Record<string, number> }> = {
  corner: { label: "Corners", weights: { corners: 0.6, crossing: 0.2, technique: 0.2 } },
  vrij: { label: "Directe vrije trappen", weights: { free_kick_taking: 0.7, technique: 0.3 } },
  penalty: { label: "Penalty's", weights: { penalty_taking: 0.7, composure: 0.3 } },
  ingooi: { label: "Verre ingooien", weights: { long_throws: 1 } },
  koppen: { label: "Koppers", fm: "Aerial Threats", weights: { jumping_reach: 0.6, heading: 0.2, strength: 0.2 } },
  loeren: { label: "Afmakers", fm: "Box Threats", weights: { finishing: 0.35, anticipation: 0.25, off_the_ball: 0.2, acceleration: 0.2 } },
  maken: { label: "Rand van de zestien", fm: "Creators", weights: { passing: 0.35, technique: 0.35, vision: 0.15, long_shots: 0.15 } },
  terug: { label: "Achterblijvers", fm: "Recovery Defenders", weights: { pace: 0.4, acceleration: 0.3, tackling: 0.15, positioning: 0.15 } },
  verdedigen: { label: "Koppen achterin", fm: "Aerial Defenders", weights: { jumping_reach: 0.6, heading: 0.2, strength: 0.2 } },
  volgen: { label: "Mandekkers", fm: "Trackers", weights: { marking: 0.35, strength: 0.2, concentration: 0.2, jumping_reach: 0.25 } },
  counter: { label: "Voorin blijven", fm: "Counter Attackers", weights: { pace: 0.45, acceleration: 0.35, dribbling: 0.2 } },
};
export const TAKERS: Job[] = ["corner", "vrij", "penalty", "ingooi"];
export const LISTS: Job[] = ["koppen", "loeren", "maken", "terug", "verdedigen", "volgen", "counter"];

export type Man = { uid: number; name: string; attributes: Record<string, number> | null; positions: Record<string, number> | null; left_foot: number | null; right_foot: number | null };
const isKeeper = (p: Pick<Man, "positions">) => (p.positions?.gk ?? 0) >= 15;

export function jobScore(p: Pick<Man, "attributes">, job: Job): number | null {
  let s = 0;
  for (const [k, w] of Object.entries(JOBS[job].weights)) {
    const v = p.attributes?.[k];
    if (v == null) return null;
    s += v * w;
  }
  return s;
}

/** Veldspelers van goed naar minder goed voor een taak. */
export function rank<P extends Man>(players: P[], job: Job): { p: P; s: number }[] {
  return players.filter((p) => !isKeeper(p)).flatMap((p) => { const s = jobScore(p, job); return s == null ? [] : [{ p, s }]; }).sort((a, b) => b.s - a.s);
}

/** Een voet telt mee vanaf 15 van de 20. */
export function foot(p: Pick<Man, "left_foot" | "right_foot">): "links" | "rechts" | "beide" | null {
  const l = (p.left_foot ?? 0) >= 15, r = (p.right_foot ?? 0) >= 15;
  return l && r ? "beide" : l ? "links" : r ? "rechts" : null;
}

export type CornerPlan<P> = { taker: P; box: P[]; edge: P[]; back: P[] };
/**
 * Verdeelt tien veldspelers over een corner: één nemer, twee op de rand, twee achterin en vijf koppers. Zo raak je je beste
 * koppers niet kwijt aan een andere taak. Koppen en de nemer wegen het zwaarst; alle verdelingen worden nagerekend.
 */
export function cornerPlan<P extends Man>(xi: P[]): CornerPlan<P> | null {
  const men = xi.filter((p) => !isKeeper(p));
  if (men.length !== 10 || men.some((p) => (["corner", "koppen", "maken", "terug"] as Job[]).some((j) => jobScore(p, j) == null))) return null;
  // Wat levert het op om een kopper voor een andere taak te gebruiken?
  const head = men.map((p) => jobScore(p, "koppen")!);
  const gain = (j: Job, w: number) => men.map((p, i) => jobScore(p, j)! * w - head[i]);
  const take = gain("corner", 2), edge = gain("maken", 0.6), back = gain("terug", 0.8);
  let best = -Infinity, pick: number[] = [];
  for (let t = 0; t < 10; t++) for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) for (let c = 0; c < 10; c++) for (let d = c + 1; d < 10; d++) {
    if (new Set([t, a, b, c, d]).size < 5) continue;
    const v = take[t] + edge[a] + edge[b] + back[c] + back[d];
    if (v > best) { best = v; pick = [t, a, b, c, d]; }
  }
  const [t, a, b, c, d] = pick;
  const by = (j: Job, is: number[]) => is.map((i) => men[i]).sort((x, y) => jobScore(y, j)! - jobScore(x, j)!);
  return { taker: men[t], edge: by("maken", [a, b]), back: by("terug", [c, d]), box: by("koppen", men.map((_, i) => i).filter((i) => !pick.includes(i))) };
}

// Plekken A1 t/m A9 van de ZaZ-corner, zoals op de afbeelding bij https://fm-arena.com/threads/set-pieces.61/
export const ZAZ_DEFEND = ["eerste paal", "midden voor de goal", "tussen eerste paal en midden", "tweede paal", "mandekking", "mandekking", "terug in de zestien", "terug in de zestien", "terug in de zestien"];

/** ZaZ: negen man verdedigen op volgorde van koppen, één blijft op de rand: de snelste die je achterin het minst mist. */
export function defendPlan<P extends Man>(xi: P[]): { box: P[]; out: P } | null {
  const heads = rank(xi, "verdedigen");
  if (heads.length !== 10) return null;
  const out = [...heads].sort((x, y) => (jobScore(y.p, "counter") ?? 0) - y.s - ((jobScore(x.p, "counter") ?? 0) - x.s))[0].p;
  return { out, box: heads.map((x) => x.p).filter((p) => p !== out) };
}

export const STEPS = ["bestand", "laden", "nemers", "lijsten", "keeper"] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (x: string): x is Step => (STEPS as readonly string[]).includes(x);
