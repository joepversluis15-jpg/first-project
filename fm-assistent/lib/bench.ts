// De beste bank van negen bij een elftal: wie valt er goed in, is elke plek gedekt, en wie heeft er minuten nodig.
import { GROUPS, MIN_FAMILIARITY, eligibleFamiliarity, impactWeight, type Candidate, type Spot, type XiSlot } from "./scoring.ts";
import { todayScore, type Promised } from "./matchday.ts";

export type Sub = Candidate & { condition: number | null; sharpness: number | null };

export const BENCH = 9, CHANGES = 5;
/** Aanname: na ruim een uur heeft een basisspeler 25 punten minder conditie. De bank komt er fris in. */
export const TIRED = 2500;
/** Een wissel speelt ongeveer het laatste half uur. */
const LATE = 1 / 3;
/** Aanname: in één op de vier wedstrijden valt er iemand vroeg uit, gemiddeld halverwege. */
const FORCED = 0.25 * 0.5;
/** Scorepunten. Voor elke plek zit de beste vervanger op de bank, of iemand die minder dan dit van hem scheelt. */
const NOISE = 0.3;
/** Hoe zwaar het telt dat iemand minder is dan de basisspeler, ook als hij alleen de tweede keus is. */
const QUALITY = 0.05;
/** Scorepunten. Wie meer dan dit onder de basisspeler zit, komt alleen op de bank als er niemand beters is. */
const FLOOR = 2;
/** Doelsaldo per seizoen. Een ruil die minder kost maakt niet uit. */
export const EVEN = 0.15;
/** Meer kandidaten doorrekenen kost tijd en verandert niets: wie hierbuiten valt, is op elke plek vijfde keus. */
const POOL = 13;

export type BenchPlace<P> = { player: P; /** plek waar hij als beste invalt */ index: number; score: number; /** plekken waar hij de eerste vervanger is */ covers: number[] };
export type BenchResult<P> = {
  places: BenchPlace<P>[];
  /** de beste vijf wissels na ruim een uur, met wat ze per seizoen opleveren */ changes: { player: P; index: number; gain: number }[];
  /** plekken waar niemand op de bank kan invallen */ open: number[];
  /** wie net zo goed op de bank kan, en voor wie */ also: { player: P; instead: P[] }[];
};

const scoreAt = (p: Sub, s: Spot) => (eligibleFamiliarity(p.positions, s.slot) < MIN_FAMILIARITY ? null : todayScore(p, s));

/** Rekent door wat een bank waard is. Los te gebruiken om jouw bank met de beste te vergelijken. */
export function benchModel<P extends Sub>(xi: XiSlot<P>[], spots: Spot[], pool: P[]) {
  const w = spots.map((s) => impactWeight(s.group, s.role));
  const field = spots.flatMap((s, i) => (s.group === "GK" ? [] : [i]));
  const now = xi.map((x, i) => (x.player ? scoreAt(x.player, spots[i]) ?? x.score ?? 1 : 1));
  const tired = xi.map((x, i) => (x.player ? todayScore({ ...x.player, condition: Math.max(0, (x.player.condition ?? 10000) - TIRED) }, spots[i]) ?? 1 : 1));
  const at = pool.map((p) => spots.map((s) => scoreAt(p, s)));
  const shift = xi.map((x) => spots.map((s) => (x.player ? scoreAt(x.player, s) : null)));
  /** Verlies als plek i leeg valt en b erin komt: rechtstreeks, of doordat één basisspeler opschuift. */
  const cover = field.map((i) => at.map((mine) => {
    let best = mine[i] == null ? Infinity : (now[i] - mine[i]!) * w[i];
    for (const j of field) {
      if (j === i || mine[j] == null || shift[j][i] == null) continue;
      best = Math.min(best, (now[i] - shift[j][i]!) * w[i] + (now[j] - mine[j]!) * w[j]);
    }
    return best;
  }));
  const gain = at.map((mine) => field.map((i) => (mine[i] == null || !xi[i].player ? 0 : (mine[i]! - tired[i]) * w[i]))); // een lege plek kun je niet wisselen

  /** Beste vijf wissels: elke invaller hooguit één plek, elke plek hooguit één invaller. */
  const step = (dp: Float64Array, b: number) => {
    const next = dp.slice();
    for (let mask = 0; mask < dp.length; mask++) {
      if (dp[mask] === -Infinity || bits(mask) >= CHANGES) continue;
      gain[b].forEach((g, k) => { const m = mask | (1 << k); if (g > 0 && m !== mask && dp[mask] + g > next[m]) next[m] = dp[mask] + g; });
    }
    return next;
  };
  const empty = () => { const dp = new Float64Array(1 << field.length).fill(-Infinity); dp[0] = 0; return dp; };
  const valueOf = (ids: number[], dp: Float64Array) => {
    let lost = 0, open = 0;
    for (const row of cover) { const m = Math.min(...ids.map((b) => row[b])); if (m === Infinity) open++; else lost += Math.max(0, m); }
    return { value: Math.max(...dp) * LATE - (lost / field.length) * FORCED, open };
  };
  const evaluate = (ids: number[]) => valueOf(ids, ids.reduce(step, empty()));
  /** Beste vervanger per plek uit iedereen die vrij is. */
  const best = cover.map((row) => Math.min(...row));
  const covered = (ids: number[]) => cover.every((row, k) => best[k] === Infinity || ids.some((b) => row[b] <= Math.max(0, best[k]) + NOISE * w[field[k]]));
  /** Hoeveel minder hij is dan de basisspeler op zijn beste plek, in doelsaldo per seizoen. */
  const behind = at.map((mine) => Math.max(0, Math.min(...field.map((i) => (mine[i] == null ? Infinity : (now[i] - mine[i]!) * w[i])))));

  const weak = at.map((mine) => !field.some((i) => mine[i] != null && now[i] - mine[i]! <= FLOOR));

  /** Wie voor wie: de vijf wissels van een gekozen bank. */
  const changes = (ids: number[]) => {
    let best: { player: P; index: number; gain: number }[] = [], top = 0;
    const total = evaluateChanges(ids);
    const walk = (k: number, used: number, list: typeof best, sum: number) => {
      if (sum > top + 1e-9) { top = sum; best = list; }
      if (k === ids.length || list.length === CHANGES || top >= total - 1e-9) return;
      field.forEach((index, f) => { const g = gain[ids[k]][f]; if (g > 0 && !(used & (1 << f))) walk(k + 1, used | (1 << f), [...list, { player: pool[ids[k]], index, gain: g }], sum + g); });
      walk(k + 1, used, list, sum);
    };
    walk(0, 0, [], 0);
    return best.sort((x, y) => y.gain - x.gain);
  };
  const evaluateChanges = (ids: number[]) => Math.max(...ids.reduce(step, empty()));
  return { field, at, cover, gain, step, empty, valueOf, evaluate, changes, covered, behind, weak, w, now };
}

/** Van achter naar voren; een DM die als centrale verdediger speelt hoort bij de DM's. */
const line = (s: Spot) => GROUPS.indexOf(s.group === "DM/CB" ? "DM" : s.group);
const bits = (n: number) => { let c = 0; for (; n; n &= n - 1) c++; return c; };

/** `need` is hoe graag iemand minuten moet krijgen (0 of hoger). Dat beslist pas als voor elke plek de beste vervanger erbij zit. */
export function bestBench<P extends Sub>(xi: XiSlot<P>[], spots: Spot[], players: P[], need: (p: P) => number): BenchResult<P> {
  const inXi = new Set(xi.map((x) => x.player?.uid));
  const free = players.filter((p) => !inXi.has(p.uid));
  const gk = spots.findIndex((s) => s.group === "GK");
  const keepers = gk < 0 ? [] : free.flatMap((p) => { const score = scoreAt(p, spots[gk]); return score == null ? [] : [{ p, score }]; }).sort((x, y) => y.score - x.score);
  const keeper = keepers.filter((k) => k.score >= keepers[0].score - 0.3).sort((x, y) => need(y.p) - need(x.p))[0];

  const all = free.filter((p) => spots.some((s) => s.group !== "GK" && scoreAt(p, s) != null));
  const rough = benchModel(xi, spots, all);
  // De beste twee per plek zijn altijd kandidaat, daarna wie als wissel het meest oplevert.
  const keep = new Set(rough.cover.flatMap((row) => row.map((v, b) => ({ v, b })).filter((x) => x.v < Infinity).sort((x, y) => x.v - y.v).slice(0, 2).map((x) => x.b)));
  for (const { b } of rough.gain.map((g, b) => ({ b, v: Math.max(...g) })).sort((x, y) => y.v - x.v)) { if (keep.size >= POOL) break; keep.add(b); }
  const pool = all.filter((_, b) => keep.has(b));
  const m = benchModel(xi, spots, pool);
  const size = Math.min(BENCH - (keeper ? 1 : 0), pool.length);

  const extra = pool.map((p, b) => (m.weak[b] ? -10 : need(p)) - m.behind[b] * QUALITY);
  const found: { ids: number[]; value: number; covered: boolean }[] = [];
  const walk = (from: number, ids: number[], dp: Float64Array) => {
    if (ids.length === size) { found.push({ ids, value: m.valueOf(ids, dp).value + ids.reduce((s, b) => s + extra[b], 0), covered: m.covered(ids) }); return; }
    for (let b = from; b <= pool.length - (size - ids.length); b++) walk(b + 1, [...ids, b], m.step(dp, b));
  };
  if (size > 0) walk(0, [], m.empty());
  const good = found.some((x) => x.covered) ? found.filter((x) => x.covered) : found;
  const pick = good.sort((x, y) => y.value - x.value)[0] ?? { ids: [], value: 0 };
  // Eén ruil die bijna niets kost: dan is het jouw keuze.
  const also = pool.flatMap((player, b) => {
    if (pick.ids.includes(b) || m.weak[b]) return [];
    const near = good.filter((x) => x.value >= pick.value - EVEN && x.ids.includes(b) && x.ids.filter((y) => !pick.ids.includes(y)).length === 1);
    return near.length ? [{ player, instead: near.map((x) => pool[pick.ids.find((y) => !x.ids.includes(y))!]) }] : [];
  });

  const changes = m.changes(pick.ids);
  const first = m.cover.map((row) => pick.ids.reduce((s, b) => (row[b] < row[s] ? b : s), pick.ids[0]));
  const places = pick.ids.map((b): BenchPlace<P> => {
    const loss = m.field.map((i, k) => ({ i, k, v: m.at[b][i] == null ? Infinity : (m.now[i] - m.at[b][i]!) * m.w[i] })).sort((x, y) => x.v - y.v);
    const index = changes.find((c) => c.player.uid === pool[b].uid)?.index ?? loss[0].i;
    return { player: pool[b], index, score: m.at[b][index]!, covers: m.field.filter((_, k) => m.cover[k][b] < Infinity && first[k] === b) };
  });
  return {
    places: [...(keeper ? [{ player: keeper.p, index: gk, score: keeper.score, covers: [gk] }] : []), ...places.sort((x, y) => line(spots[x.index]) - line(spots[y.index]) || x.index - y.index)],
    changes, open: [...(keeper || gk < 0 ? [] : [gk]), ...m.field.filter((_, k) => pick.ids.every((b) => m.cover[k][b] === Infinity))], also,
  };
}

/** Hoe graag iemand minuten moet krijgen: hoever hij achterloopt op zijn afspraak, en bij eigen talent hoeveel hij nog groeit. */
export const wants = (time: Time, p: { age: number | null; on_loan: boolean | null }, growth: number) =>
  time.behind + (time.promised ? 0.5 : 0) + (!p.on_loan && (p.age ?? 99) <= 21 ? Math.max(0, growth) / 8 : 0);

/**
 * Welk deel van de speeltijd bij een afgesproken status hoort. Eigen schatting: FM geeft hier geen getal voor.
 * Een status die er niet bij staat (keeper, jeugd) krijgt geen norm.
 */
const SHARE: Record<string, number> = { STAR_PLAYER: 0.75, IMPORTANT_PLAYER: 0.65, REGULAR_STARTER: 0.5, SQUAD_PLAYER: 0.25, IMPACT_SUB: 0.15, FRINGE_PLAYER: 0.05 };

export type Time = { share: number; want: number | null; behind: number; promised: boolean };
/** Lopende beloftes over speeltijd: speler -> einddatum. */
export const promisedTime = (list: Promised[] | null | undefined, today: string) =>
  new Map((list ?? []).filter((x) => x.kind === "PLAYING_TIME" && (!x.due || x.due >= today)).map((x) => [x.uid, x.due]));
/** Gespeelde minuten tegenover zijn afspraak. Bij een huurling is de status die van zijn eigen club, dus die telt niet. */
export function playingTime(p: { squad_status: string | null; on_loan: boolean | null }, minutes: number, total: number, promised = false): Time {
  const share = total ? minutes / total : 0, want = p.on_loan ? null : SHARE[p.squad_status ?? ""] ?? null;
  return { share, want, promised, behind: want == null || !total ? 0 : Math.max(0, want - share) };
}
