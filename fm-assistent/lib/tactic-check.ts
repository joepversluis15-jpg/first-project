// Tactiekcheck: jouw wedstrijden met een tactiek naast de test van diezelfde tactiek op FM-Arena.
import type { RawTactic } from "./tactic.ts";

/** Eén speler in één wedstrijd. min = gespeelde minuten, sub = ingevallen, r = cijfer. */
export type Appearance = { uid: number; name: string; code: string; min: number; sub: boolean; g: number; a: number; r: number | null };
export type Match = {
  date: string; opponent: string; home: boolean; competition_id: number | null;
  goals_for: number | null; goals_against: number | null; xg_for: number | null; xg_against: number | null;
  shots_for: number | null; shots_against: number | null; possession: number | null; lineup: Appearance[] | null;
};

export type Line = { rating: number; goals: number; assists: number };
/** Per seizoen van 38 wedstrijden. lines: alle plekken met dezelfde positie opgeteld (cijfer gemiddeld). */
export type Bench = { url: string; played: number; points: number; gf: number; ga: number; xgf: number; xga: number; lines: Record<string, Line> };
const SEASON = 38;

// Overgenomen van de tactiekpagina's op FM-Arena (24 december 2026).
export const BENCH: Record<string, Bench> = {
  "LXS 2143 v29.61 WB WOW": {
    url: "https://fm-arena.com/threads/lxs-2143-v29-61-wb-wow.1239/", played: 5400, points: 81.1, gf: 127, ga: 73, xgf: 106, xga: 69,
    lines: {
      GK: { rating: 7.24, goals: 0, assists: 0 }, DC: { rating: 7.0, goals: 2, assists: 0 }, DM: { rating: 6.86, goals: 1, assists: 1 },
      MR: { rating: 7.2, goals: 4, assists: 20 }, ML: { rating: 7.04, goals: 5, assists: 16 }, MC: { rating: 7.1, goals: 18, assists: 19 },
      ST: { rating: 7.87, goals: 96, assists: 58 },
    },
  },
  "LXS 2143 v29 WB WOW": {
    url: "https://fm-arena.com/threads/lxs-2143-v29-wb-wow.963/", played: 5400, points: 79, gf: 124, ga: 73, xgf: 104, xga: 70,
    lines: {
      GK: { rating: 7.27, goals: 0, assists: 0 }, DC: { rating: 7.01, goals: 2, assists: 0 }, DM: { rating: 6.84, goals: 1, assists: 1 },
      MR: { rating: 7.2, goals: 4, assists: 20 }, ML: { rating: 7.01, goals: 5, assists: 15 }, MC: { rating: 7.08, goals: 18, assists: 18 },
      ST: { rating: 7.84, goals: 93, assists: 57 },
    },
  },
  "TRSH 3133 CWDWB": {
    url: "https://fm-arena.com/threads/trsh-3133-cwdwb.887/", played: 2700, points: 77.6, gf: 105, ga: 61, xgf: 90, xga: 59,
    lines: {
      GK: { rating: 7.09, goals: 0, assists: 0 }, DC: { rating: 6.98, goals: 4, assists: 2 }, DM: { rating: 6.86, goals: 0, assists: 1 },
      MR: { rating: 7.14, goals: 5, assists: 18 }, ML: { rating: 7.09, goals: 4, assists: 17 }, MC: { rating: 6.93, goals: 10, assists: 7 },
      ST: { rating: 7.67, goals: 80, assists: 48 },
    },
  },
};

const count = (codes: string[]) => codes.reduce((m, c) => m.set(c, (m.get(c) ?? 0) + 1), new Map<string, number>());
/** De posities met bal, als sleutel. Twee versies van dezelfde tactiek hebben dezelfde sleutel. */
export const shapeOf = (t: Pick<RawTactic, "slots">) => t.slots.map((s) => s.ip ?? "MC").sort().join(" ");

/** Van een vertrokken speler kan de regel ontbreken; met minder dan dit aantal basisspelers gok ik niet. */
const ENOUGH = 9;
/** Welke van deze vormen speelde je? null als de opstelling ontbreekt, te onvolledig is of bij geen of meer vormen past. */
export function shapeOfMatch(m: Pick<Match, "lineup">, shapes: string[]): string | null {
  const start = (m.lineup ?? []).filter((x) => !x.sub).map((x) => x.code);
  if (start.length < ENOUGH || start.length > 11) return null;
  const have = count(start);
  const fits = [...new Set(shapes)].filter((s) => { const want = count(s.split(" ")); return [...have].every(([c, n]) => n <= (want.get(c) ?? 0)); });
  return fits.length === 1 ? fits[0] : null;
}

/** 1 juli van het lopende seizoen. */
export const seasonStart = (today: string) => { const [y, m] = today.split("-").map(Number); return `${m >= 7 ? y : y - 1}-07-01`; };

export type Summary = { n: number; points: number; gf: number; ga: number; xgf: number; xga: number };
/** Gemiddelden per wedstrijd. Wedstrijden zonder uitslag of xG tellen niet mee. */
export function summarize(all: Match[]): Summary | null {
  const ms = all.filter((m) => m.goals_for != null && m.goals_against != null && m.xg_for != null && m.xg_against != null);
  if (!ms.length) return null;
  const mean = (f: (m: Match) => number) => ms.reduce((s, m) => s + f(m), 0) / ms.length;
  return {
    n: ms.length, points: mean((m) => (m.goals_for! > m.goals_against! ? 3 : m.goals_for === m.goals_against ? 1 : 0)),
    gf: mean((m) => m.goals_for!), ga: mean((m) => m.goals_against!), xgf: mean((m) => m.xg_for!), xga: mean((m) => m.xg_against!),
  };
}
export const benchSummary = (b: Bench): Summary => ({
  n: b.played, points: b.points / SEASON, gf: b.gf / SEASON, ga: b.ga / SEASON, xgf: b.xgf / SEASON, xga: b.xga / SEASON,
});

export type Verdict = "boven" | "volgens" | "onder" | "weinig";
export type PlayerLine = { uid: number; name: string; min: number; g: number; a: number; r: number | null };
export type LineResult = { code: string; goals: number; assists: number; expected: number; rating: number | null; bench: Line; attack: boolean; verdict: Verdict; players: PlayerLine[] };

const rated = (xs: Appearance[]) => {
  const ys = xs.filter((x) => x.r != null && x.min > 0);
  const min = ys.reduce((s, x) => s + x.min, 0);
  return min ? ys.reduce((s, x) => s + x.r! * x.min, 0) / min : null;
};
const sum = (xs: Appearance[], f: (x: Appearance) => number) => xs.reduce((s, x) => s + f(x), 0);

/** Aanvallende plekken beoordelen we op goals plus assists, de rest op het cijfer. */
const ATTACK = 15;
const RATING_GAP = 0.2;
const MIN_MATCHES = 5;

/** Per positie: wat leverden je spelers op tegenover de test, en is dat meer dan toeval? */
export function lines(matches: Match[], bench: Bench): LineResult[] {
  const all = matches.flatMap((m) => m.lineup ?? []);
  return Object.entries(bench.lines).map(([code, b]) => {
    const xs = all.filter((x) => x.code === code);
    const goals = sum(xs, (x) => x.g), assists = sum(xs, (x) => x.a), rating = rated(xs);
    const attack = b.goals + b.assists >= ATTACK;
    const expected = ((b.goals + b.assists) * matches.length) / SEASON;
    // Goals en assists zijn telwerk: de toevallige spreiding is ongeveer de wortel van wat je verwacht.
    const off = attack ? (goals + assists - expected) / Math.sqrt(expected || 1) / 1.5 : ((rating ?? b.rating) - b.rating) / RATING_GAP;
    const byUid = Map.groupBy(xs, (x) => x.uid);
    return {
      code, goals, assists, expected, rating, bench: b, attack,
      verdict: matches.length < MIN_MATCHES ? "weinig" : off <= -1 ? "onder" : off >= 1 ? "boven" : "volgens",
      players: [...byUid.values()].map((ys) => ({ uid: ys[0].uid, name: ys[0].name, min: sum(ys, (x) => x.min), g: sum(ys, (x) => x.g), a: sum(ys, (x) => x.a), r: rated(ys) })).sort((p, q) => q.min - p.min),
    };
  });
}
