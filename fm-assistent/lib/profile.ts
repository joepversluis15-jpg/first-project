// Waar staat een speler tegenover de basisspelers op zijn positie in de competitie? Alles hier werkt met
// percentielen: 50 is de middelste basisspeler, 90 is beter dan negen van de tien.
import { ATTR_LABEL, percentile, roleWeights, type Group, type Scouted } from "./scoring.ts";

type Attrs = Record<string, Scouted | null | undefined> | null | undefined;
export type Part = { label: string; value: number; pct: number };
export type Axis = { key: string; label: string; value: number; pct: number; parts: Part[] };
/** Per attribuut en per categorie de waarden van alle basisspelers op een positie, zonder namen. */
export type LeagueProfile = Record<string, number[]>;

// Dezelfde acht hoeken als de veelhoek op het spelersprofiel in FM, met de klok mee vanaf boven.
const FIELD: Record<string, string[]> = {
  Defending: ["marking", "tackling", "positioning"],
  Physical: ["agility", "balance", "stamina", "strength"],
  Speed: ["acceleration", "pace"],
  Vision: ["passing", "flair", "vision"],
  Attacking: ["finishing", "composure", "off_the_ball"],
  Technical: ["dribbling", "first_touch", "technique"],
  Aerial: ["heading", "jumping_reach"],
  Mental: ["anticipation", "bravery", "concentration", "decisions", "determination", "teamwork"],
};
const KEEPER: Record<string, string[]> = {
  "Shot Stopping": ["one_on_ones", "reflexes"],
  Physical: ["agility", "balance", "stamina", "strength"],
  Speed: ["acceleration", "pace"],
  Mental: ["anticipation", "bravery", "concentration", "decisions", "determination", "teamwork"],
  Communication: ["command_of_area", "communication"],
  Eccentricity: ["eccentricity"],
  Distribution: ["kicking", "throwing"],
  Aerial: ["aerial_reach", "handling"],
};
const categories = (g: Group) => (g === "GK" ? KEEPER : FIELD);

const LABEL: Record<string, string> = { one_on_ones: "One on Ones", off_the_ball: "Off the Ball", command_of_area: "Command of Area" };
const label = (k: string) => ATTR_LABEL[k] ?? LABEL[k] ?? k.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const mid = (v: Scouted | null | undefined) => (v == null ? null : typeof v === "number" ? v : (v.min + v.max) / 2);
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Gemiddelde van een categorie, of null als een attribuut ontbreekt. */
function category(attrs: Attrs, keys: string[]): number | null {
  const xs = keys.map((k) => mid(attrs?.[k]));
  return xs.every((x): x is number => x != null) ? mean(xs) : null;
}

export function leagueProfile(players: Attrs[], g: Group): LeagueProfile {
  const cats = categories(g);
  const keys = new Set([...Object.values(cats).flat(), ...Object.keys(roleWeights(g))]);
  const nums = (f: (a: Attrs) => number | null) => players.map(f).filter((x): x is number => x != null);
  return {
    ...Object.fromEntries([...keys].map((k) => [k, nums((a) => mid(a?.[k]))])),
    ...Object.fromEntries(Object.entries(cats).map(([c, ks]) => [`cat:${c}`, nums((a) => category(a, ks))])),
  };
}

const part = (attrs: Attrs, league: LeagueProfile, k: string): Part[] => {
  const v = mid(attrs?.[k]);
  return v == null || !league[k]?.length ? [] : [{ label: label(k), value: v, pct: percentile(v, league[k]) }];
};

/** De acht categorieën van FM. Een categorie waarvan niet alles bekend is, valt weg. */
export function categoryAxes(attrs: Attrs, league: LeagueProfile | undefined, g: Group): Axis[] {
  if (!league) return [];
  return Object.entries(categories(g)).flatMap(([c, keys]) => {
    const v = category(attrs, keys);
    const all = league[`cat:${c}`];
    return v == null || !all?.length ? [] : [{ key: c, label: c, value: round1(v), pct: percentile(v, all), parts: keys.flatMap((k) => part(attrs, league, k)) }];
  });
}

/** De acht attributen die op deze rol het meest opleveren volgens de tests, belangrijkste bovenaan. */
export function countingAxes(attrs: Attrs, league: LeagueProfile | undefined, g: Group, role?: string | null): Axis[] {
  if (!league) return [];
  return Object.entries(roleWeights(g, role)).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .flatMap(([k]) => part(attrs, league, k).map((p) => ({ key: k, label: p.label, value: p.value, pct: p.pct, parts: [] })));
}

export type Distribution = { from: number; step: number; counts: number[]; n: number; median: number };

/** Hoeveel basisspelers er per half punt score zijn. */
export function distribution(scores: number[], median: number, step = 0.5): Distribution | null {
  if (!scores.length) return null;
  const from = Math.floor(Math.min(...scores) / step) * step;
  const counts: number[] = new Array(Math.floor((Math.max(...scores) - from) / step) + 1).fill(0);
  for (const s of scores) counts[Math.floor((s - from) / step)]++;
  return { from, step, counts, n: scores.length, median };
}
