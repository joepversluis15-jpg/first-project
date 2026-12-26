import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { supabaseAdmin } from "./supabase/admin";
import type { HistoryRow } from "./history";
import {
  DEFAULT_FORMATION,
  FORMATIONS,
  MIN_FAMILIARITY,
  WEIGHTS,
  bestEleven,
  eligibleFamiliarity,
  groupScore,
  groupsForPositions,
  impactWeight,
  ownScore,
  percentile,
  quantile,
  spotScore,
  type Group,
  type XiSlot,
} from "./scoring";
import { activeTactic, distinctRoles, phasesOf, fallbackPlekken, plekken, type Plek, type RawTactic, type RoleKey, type Selected } from "./tactic";
import { blend, declineAge, futureScore, isFocus, projectCa, type Focus, type Known } from "./potential";
import { leagueProfile, type LeagueProfile } from "./profile";
import type { Matchday } from "./matchday";
import { seasonStart, type Match } from "./tactic-check";
import { lastPlayed } from "./sync-status";

export type Settings = {
  competition_id?: number;
  /** naam van de gekozen tactiek; leeg = de tactiek die bij je opstelling past */
  tactic?: string;
  /** zelf gekozen rollen: tactieknaam -> plek -> rol */
  roles?: Record<string, Record<string, string>>;
  focus?: Focus;
  plan?: { out: number[]; in: string[] };
  /** afgevinkte stappen bij standaardsituaties */
  setPieces?: string[];
};

export type Save = {
  id: string;
  name: string;
  in_game_date: string | null;
  game_build: string | null;
  managed_club_uid: number;
  managed_club_name: string;
  managed_club_reputation: number | null;
  nation_id: number | null;
  current_sync_id: string | null;
  synced_at: string | null;
  settings: Settings;
};

export type Player = {
  uid: number;
  name: string;
  age: number | null;
  club_uid: number | null;
  club_name: string | null;
  team_slot: number | null;
  ca: number | null;
  pa: number | null;
  /** verborgen groeiplafond 1-5, alleen van eigen spelers; 0 of leeg = onbekend */
  growth_tier: number | null;
  natural_positions: string[] | null;
  positions: Record<string, number> | null;
  attributes: Record<string, number> | null;
  personality: Record<string, number> | null;
  transfer_value: number | null;
  wage: number | null;
  contract_end: string | null;
  squad_status: string | null;
  on_loan: boolean | null;
  loan_parent_club_uid: number | null;
  loan_parent_club_name: string | null;
  loan_end: string | null;
  sharpness: number | null;
  condition: number | null;
  left_foot: number | null;
  right_foot: number | null;
  reputation_current: number | null;
};

const PLAYER_COLS =
  "uid,name,age,club_uid,club_name,team_slot,ca,pa,growth_tier,natural_positions,positions,attributes,personality,transfer_value,wage,contract_end,squad_status,on_loan,loan_parent_club_uid,loan_parent_club_name,loan_end,sharpness,condition,left_foot,right_foot,reputation_current";

// Competitie-id's uit de FM27-database (de save zelf bewaart geen namen).
const COMPETITION_NAMES: Record<number, string> = {
  7: "Premier League",
  8: "Championship",
  9: "League One",
  10: "League Two",
  21: "Eredivisie",
  150: "National League",
};
export const competitionName = (id: number) => COMPETITION_NAMES[id] ?? `Competitie ${id}`;

export type Standing = {
  position: number; club_uid: number; played: number; won: number; drawn: number; lost: number;
  goals_for: number; goals_against: number; points: number;
};
export type Competition = { competition_id: number; standings: Standing[]; avgReputation: number };

// ---------------------------------------------------------------- saves

// ---------------------------------------------------------------- cache

/**
 * Geheugencache per sync. De data van een sync verandert nooit meer (een nieuwe sync krijgt een
 * nieuwe sync_id en de site schakelt pas om als alles binnen is), dus een sleutel met sync_id raakt
 * nooit verouderd. Zo wordt een save één keer uit Supabase gehaald in plaats van bij elk
 * paginabezoek. Op globalThis, zodat hij ook een hot reload in dev-modus overleeft.
 */
const store = ((globalThis as { __fmCache?: Map<string, Promise<unknown>> }).__fmCache ??= new Map());
const MAX_ENTRIES = 60;

function bySync<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Promise<T> | undefined;
  if (hit) {
    store.delete(key); // achteraan zetten: het minst recent gebruikte valt er het eerst uit
    store.set(key, hit);
    return hit;
  }
  const p = load();
  store.set(key, p);
  p.catch(() => store.delete(key)); // een mislukte lading niet onthouden
  while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value!);
  return p;
}

export const listSaves = cache(async (): Promise<Save[]> => {
  const { data, error } = await supabaseAdmin()
    .from("fm_saves")
    .select("*")
    .not("current_sync_id", "is", null)
    .order("synced_at", { ascending: false });
  if (error) throw new Error(error.message);
  // De save waarin je het laatst speelde eerst (niet de laatst gesyncte: die volgorde is toeval).
  const saves = (data ?? []) as Save[];
  const played = await Promise.all(saves.map((s) => lastPlayed(s.name)));
  return saves.map((s, i) => ({ s, t: played[i] ?? 0 })).sort((a, b) => b.t - a.t).map((x) => x.s);
});

export const SAVE_COOKIE = "fm_save";

export const activeSave = cache(async (): Promise<Save | null> => {
  const saves = await listSaves();
  const wanted = (await cookies()).get(SAVE_COOKIE)?.value;
  return saves.find((s) => s.id === wanted) ?? saves[0] ?? null;
});

// ---------------------------------------------------------------- spelers

/** PostgREST geeft max. 1000 rijen per verzoek: haal in pagina's op. */
async function allPages<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export const loadSquad = cache((save: Save) =>
  bySync(`squad:${save.current_sync_id}:${save.managed_club_uid}`, () => fetchSquad(save)));

async function fetchSquad(save: Save) {
  const db = supabaseAdmin();
  const club = save.managed_club_uid;
  const rows = await allPages<Player>((a, b) =>
    db.from("fm_players").select(PLAYER_COLS)
      .eq("sync_id", save.current_sync_id!)
      .or(`club_uid.eq.${club},loan_parent_club_uid.eq.${club}`)
      .order("uid").range(a, b),
  );
  return {
    squad: rows.filter((p) => p.club_uid === club),
    loanedOut: rows.filter((p) => p.club_uid !== club),
  };
}

function loadClubPlayers(save: Save, clubUids: number[]): Promise<Player[]> {
  const db = supabaseAdmin();
  const key = `clubplayers:${save.current_sync_id}:${[...clubUids].sort((a, b) => a - b).join(",")}`;
  return bySync(key, () => allPages<Player>((a, b) =>
    db.from("fm_players").select(PLAYER_COLS)
      .eq("sync_id", save.current_sync_id!)
      .eq("detailed", true)
      .in("club_uid", clubUids)
      .order("uid").range(a, b),
  ));
}

export const loadClubs = cache((save: Save) => bySync(`clubs:${save.current_sync_id}`, async () => {
  const db = supabaseAdmin();
  const rows = await allPages<{ uid: number; name: string; short_name: string; reputation: number | null }>((a, b) =>
    db.from("fm_clubs").select("uid,name,short_name,reputation").eq("sync_id", save.current_sync_id!).order("uid").range(a, b),
  );
  return new Map(rows.map((c) => [c.uid, c]));
}));

export const loadCompetitions = cache((save: Save): Promise<Competition[]> => bySync(`comps:${save.current_sync_id}`, async () => {
  const [{ data, error }, clubs] = await Promise.all([
    supabaseAdmin().from("fm_competitions").select("competition_id,standings").eq("sync_id", save.current_sync_id!),
    loadClubs(save),
  ]);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { competition_id: number; standings: Standing[] }[])
    .map((c) => ({
      ...c,
      avgReputation: c.standings.reduce((s, r) => s + (clubs.get(r.club_uid)?.reputation ?? 0), 0) / c.standings.length,
    }))
    .sort((a, b) => b.avgReputation - a.avgReputation);
}));

/**
 * De competitie om je selectie mee te vergelijken. Standaard: je eigen competitie, maar na een
 * afgerond seizoen met promotie (top 2) of degradatie (laatste 3) de competitie waar je heen gaat.
 */
export function defaultCompetition(save: Save, comps: Competition[]): { comp: Competition; reason: string } | null {
  // Alleen divisies (één per niveau); regionale groepen met 18 clubs vallen buiten de hoofdpiramide.
  const levels = comps.filter((c) => c.standings.length >= 20);
  const i = levels.findIndex((c) => c.standings.some((r) => r.club_uid === save.managed_club_uid));
  if (i < 0) return levels[0] ? { comp: levels[0], reason: "hoogste competitie" } : null;
  const own = levels[i];
  const row = own.standings.find((r) => r.club_uid === save.managed_club_uid)!;
  const n = own.standings.length;
  const finished = own.standings.every((r) => r.played >= (n - 1) * 2);
  if (finished && row.position <= 2 && i > 0) return { comp: levels[i - 1], reason: `gepromoveerd uit de ${competitionName(own.competition_id)}` };
  if (finished && row.position > n - 3 && i < levels.length - 1) return { comp: levels[i + 1], reason: `gedegradeerd uit de ${competitionName(own.competition_id)}` };
  return { comp: own, reason: "je huidige competitie" };
}

// ---------------------------------------------------------------- eigen club

export type SeasonStats = {
  uid: number; starts: number; subs: number; minutes: number; goals: number; assists: number; xg: number; npxg: number;
  xa: number; clean_sheets: number; conceded: number; xg_prevented: number; mistakes: number; rating: number | null;
};
export type Finances = { month: string; balance: number | null; transfer_budget: number | null; wage_budget: number | null; wage_payroll: number | null };
type ClubState = { tactics: RawTactic[]; selection: Selected[]; season_stats: SeasonStats[]; finances: Finances | null; matchday: Matchday | null };

export const loadClubState = cache((save: Save): Promise<ClubState> => bySync(`state:${save.current_sync_id}`, async () => {
  const { data, error } = await supabaseAdmin().from("fm_club_state")
    .select("tactics,selection,season_stats,finances,matchday").eq("sync_id", save.current_sync_id!).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ClubState | null) ?? { tactics: [], selection: [], season_stats: [], finances: null, matchday: null };
}));

/** Officiële wedstrijden van dit seizoen, oudste eerst. Na het terugladen van een oude save tellen latere wedstrijden niet mee. */
export const loadMatches = cache(async (save: Save): Promise<Match[]> => {
  const today = save.in_game_date ?? new Date().toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin().from("fm_matches")
    .select("date,opponent,home,competition_id,goals_for,goals_against,xg_for,xg_against,shots_for,shots_against,possession,lineup")
    .eq("save_id", save.id).gte("date", seasonStart(today)).lte("date", today).order("date");
  if (error) throw new Error(error.message);
  return data as Match[];
});

// ---------------------------------------------------------------- analyse

export type ClubXi = {
  club_uid: number;
  name: string;
  isOwn: boolean;
  xi: XiSlot<Player>[];
  strength: number; // som van score x gewicht: doelsaldo-eenheden
  avgScore: number;
  standing: Standing | null;
};

/** Jouw plek tegenover de basisspelers op die positie in de competitie. */
export type SlotComparison = {
  index: number;
  plek: Plek;
  leagueScores: number[];
  /** dezelfde basisspelers, maar beoordeeld op de positie met bal en zonder bal */
  phaseScores: { ip: number[]; oop: number[] };
  p25: number;
  median: number;
  p75: number;
  best: number;
};

export type Kind = "eerste" | "jeugd" | "verhuurd";
export type SpotRating = { now: number; future: number; familiarity: number };
/** Een eigen speler met zijn score op elke rol van je tactiek die hij kan spelen. */
export type Rated = {
  p: Player;
  kind: Kind;
  /** nummer van de plek -> score; alleen plekken die hij genoeg kent (MIN_FAMILIARITY) */
  spots: Map<number, SpotRating>;
  /** zijn beste plek in je tactiek, of zijn beste gewone positie als hij niet in de tactiek past */
  best: { plek: Plek | null; group: Group; now: number; future: number } | null;
  projectedCa: number | null;
  stats: SeasonStats | null;
};

export type Analysis = {
  save: Save;
  tactic: RawTactic | null;
  tactics: string[];
  /** is dit de tactiek waar je opstelling in de save bij hoort? */
  isActiveTactic: boolean;
  /** de tactiek waar je opstelling in de save het best bij past */
  lineupTactic: string | null;
  plekken: Plek[];
  roles: RoleKey[];
  competition: Competition;
  competitionReason: string;
  competitions: Competition[];
  clubs: ClubXi[]; // gesorteerd op sterkte, inclusief jij
  own: ClubXi;
  ownRank: number;
  /** jouw opstelling uit de save; null als die niet bij deze tactiek hoort */
  lineup: XiSlot<Player>[] | null;
  /** beste elf over drie seizoenen: eigen spelers plus wie terugkomt van verhuur, zonder huurlingen */
  futureXi: XiSlot<Player>[];
  comparisons: SlotComparison[];
  /** startersscores per groep in de competitie (exclusief jij), voor percentielen */
  groupScores: Record<Group, number[]>;
  /** gemiddelde attributen van de basisspelers per positie in de competitie, voor de uitleg */
  norms: Record<Group, Record<string, number>>;
  /** alle attributen van die basisspelers als losse getallenreeksen, voor percentielen. Nooit per speler tonen. */
  league: Partial<Record<Group, LeagueProfile>>;
  squad: Player[];
  loanedOut: Player[];
  rated: Rated[];
  finances: Finances | null;
  /** programma, blessures en schorsingen; null bij een sync van voor deze functie */
  matchday: Matchday | null;
  /** de bank in je save; leeg als die niet bij deze tactiek hoort */
  subs: number[];
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const xiStrength = (xi: XiSlot<Player>[]) => xi.reduce((s, x) => s + x.value, 0);

function clubXi(uid: number, name: string, isOwn: boolean, players: Player[], spots: Plek[], standing: Standing | null, current?: Map<number, number>): ClubXi {
  const xi = bestEleven(players, spots, isOwn ? ownScore : spotScore, current);
  return {
    club_uid: uid, name, isOwn, xi, standing,
    strength: xiStrength(xi),
    avgScore: avg(xi.filter((x) => x.score != null).map((x) => x.score!)),
  };
}

/** Groeiplafond en leeftijd waarop hij fysiek terugloopt, uit zijn eigen karakter. */
export const known = (p: Player): Required<Known> => ({
  tier: p.growth_tier,
  declineFrom: declineAge({ ...p.personality, determination: p.attributes?.determination, injury_proneness: p.attributes?.injury_proneness, strength: p.attributes?.strength }, (p.positions?.gk ?? 0) >= 15),
});
export const playerFuture = (p: Player, now: number) =>
  p.ca != null && p.pa != null && p.age != null ? futureScore(now, p.ca, p.pa, p.age, known(p)) : now;

export const focusOf = (save: Save): Focus => (isFocus(save.settings.focus) ? save.settings.focus : "balans");

/** De hele analyse, per sync + tactiek + rollen + competitie één keer uitgerekend. Niet muteren. */
export const analyze = cache((save: Save): Promise<Analysis | null> => {
  const { tactic, roles, competition_id } = save.settings;
  return bySync(`analysis:${save.current_sync_id}:${tactic ?? "auto"}:${JSON.stringify(roles ?? {})}:${competition_id ?? "auto"}`, () => runAnalysis(save));
});

function rate(p: Player, kind: Kind, list: Plek[], stats: SeasonStats | null): Rated {
  const spots = new Map<number, SpotRating>();
  let best: Rated["best"] = null;
  for (const plek of list) {
    const familiarity = eligibleFamiliarity(p.positions, plek.slot);
    if (familiarity < MIN_FAMILIARITY) continue;
    const now = ownScore(p, plek);
    if (now == null) continue;
    const future = playerFuture(p, now);
    spots.set(plek.n, { now, future, familiarity });
    if (!best || now > best.now) best = { plek, group: plek.group, now, future };
  }
  if (!best) {
    const g = bestGroup(p);
    if (g) best = { plek: null, group: g.group, now: g.score, future: playerFuture(p, g.score) };
  }
  const projectedCa = p.ca != null && p.pa != null && p.age != null ? projectCa(p.ca, p.pa, p.age, p.growth_tier) : null;
  return { p, kind, spots, best, projectedCa, stats };
}

async function runAnalysis(save: Save): Promise<Analysis | null> {
  const [comps, clubs, { squad, loanedOut }, state] = await Promise.all([
    loadCompetitions(save), loadClubs(save), loadSquad(save), loadClubState(save),
  ]);
  const active = activeTactic(state.tactics, state.selection, new Map(squad.map((p) => [p.uid, p.positions])), save.settings.tactic);
  const tactic = state.tactics.find((t) => t.name === save.settings.tactic) ?? active ?? state.tactics[0] ?? null;
  const list = tactic ? plekken(tactic, save.settings.roles?.[tactic.name]) : fallbackPlekken(FORMATIONS[DEFAULT_FORMATION]);

  const chosen = comps.find((c) => c.competition_id === save.settings.competition_id);
  const def = defaultCompetition(save, comps);
  const competition = chosen ?? def?.comp;
  if (!competition) return null;
  const reason = chosen ? "zelf gekozen" : def!.reason;

  const otherUids = competition.standings.map((r) => r.club_uid).filter((u) => u !== save.managed_club_uid);
  const others = await loadClubPlayers(save, otherUids);
  const byClub = new Map<number, Player[]>();
  for (const p of others) {
    const xs = byClub.get(p.club_uid!);
    if (xs) xs.push(p);
    else byClub.set(p.club_uid!, [p]);
  }

  const standingOf = (uid: number) => competition.standings.find((r) => r.club_uid === uid) ?? null;
  const isActiveTactic = tactic != null && tactic === active;
  const current = new Map(isActiveTactic ? state.selection.filter((s) => !s.sub).map((s) => [s.uid, list.findIndex((p) => p.n === s.slot)]) : []);
  const own = clubXi(save.managed_club_uid, save.managed_club_name, true, squad, list, standingOf(save.managed_club_uid), current);
  const rivals = otherUids.map((u) => clubXi(u, clubs.get(u)?.name ?? `Club ${u}`, false, byClub.get(u) ?? [], list, standingOf(u)));
  const all = [own, ...rivals].sort((a, b) => b.strength - a.strength);

  const starters = {} as Record<Group, Player[]>;
  for (const c of rivals) for (const x of c.xi) if (x.player) (starters[x.group] ??= []).push(x.player);
  const groupScores = {} as Record<Group, number[]>;
  const norms = {} as Record<Group, Record<string, number>>;
  const league: Analysis["league"] = {};
  for (const [g, ps] of Object.entries(starters) as [Group, Player[]][]) {
    groupScores[g] = ps.map((p) => groupScore(p.attributes, g)).filter((x): x is number => x != null);
    league[g] = leagueProfile(ps.map((p) => p.attributes), g);
    norms[g] = Object.fromEntries(Object.keys(WEIGHTS[g]).map((k) => [k, avg(ps.map((p) => p.attributes?.[k] ?? 0))]));
  }

  const comparisons = list.map((plek, index): SlotComparison => {
    // Alle basisspelers op die positie, beoordeeld op jouw rol.
    const leagueScores = (starters[plek.group] ?? []).map((p) => groupScore(p.attributes, plek.group, plek.role)).filter((x): x is number => x != null);
    const inPhase = ({ group, role }: { group: Group; role: string | null }) => (starters[plek.group] ?? []).map((p) => groupScore(p.attributes, group, role)).filter((x): x is number => x != null);
    const [ip, oop] = phasesOf(plek);
    return {
      index, plek, leagueScores, phaseScores: { ip: inPhase(ip), oop: inPhase(oop) },
      p25: quantile(leagueScores, 0.25), median: quantile(leagueScores, 0.5), p75: quantile(leagueScores, 0.75),
      best: leagueScores.length ? Math.max(...leagueScores) : NaN,
    };
  });

  const byUid = new Map(squad.map((p) => [p.uid, p]));
  const lineup = isActiveTactic && state.selection.some((s) => !s.sub)
    ? list.map((plek): XiSlot<Player> => {
        const p = byUid.get(state.selection.find((s) => !s.sub && s.slot === plek.n)?.uid ?? -1) ?? null;
        const score = p ? ownScore(p, plek) : null;
        return { slot: plek.slot, group: plek.group, player: p, score, value: (score ?? 0) * impactWeight(plek.group, plek.role) };
      })
    : null;

  const stats = new Map(state.season_stats.map((s) => [s.uid, s]));
  const rated = [
    ...squad.map((p) => rate(p, p.team_slot === 0 ? "eerste" : "jeugd", list, stats.get(p.uid) ?? null)),
    ...loanedOut.map((p) => rate(p, "verhuurd", list, null)),
  ];

  const later = bestEleven([...squad.filter((p) => !p.on_loan), ...loanedOut], list, (p, spot) => {
    const s = ownScore(p, spot);
    return s == null ? null : playerFuture(p, s);
  }, current);

  return {
    save, tactic, tactics: state.tactics.map((t) => t.name), isActiveTactic, lineupTactic: active?.name ?? null, plekken: list, roles: distinctRoles(list),
    competition, competitionReason: reason, competitions: comps,
    clubs: all, own, ownRank: all.indexOf(own) + 1, lineup, futureXi: later, comparisons, groupScores, norms, league,
    squad, loanedOut, rated, finances: state.finances, matchday: state.matchday, subs: lineup ? state.selection.filter((s) => s.sub).map((s) => s.uid) : [],
  };
}

/** Eén cijfer uit nu en later. Een huurling vertrekt, dus bij hem telt alleen nu. */
export const totalOf = (r: Rated, s: { now: number; future: number }, focus: Focus) =>
  blend(s.now, r.p.on_loan && r.kind !== "verhuurd" ? null : s.future, focus);

/** Percentiel van een score op een plek, tegenover de basisspelers in de competitie. */
export const pctOn = (c: SlotComparison, score: number | null) =>
  score == null || !c.leagueScores.length ? null : percentile(score, c.leagueScores);
/** Doelsaldo per seizoen tussen twee scores op een plek. */
export const goalsOn = (plek: Plek, diff: number) => diff * impactWeight(plek.group, plek.role);

/** Beste positie van een speler: de groep (met 15+ positiekennis) waar zijn score het hoogst is. */
export function bestGroup(p: Player): { group: Group; score: number } | null {
  const groups = new Set<Group>(groupsForPositions(p.natural_positions ?? []));
  if (p.positions) {
    const fam: [string, Group][] = [["gk", "GK"], ["dc", "CB"], ["dl", "FB"], ["dr", "FB"], ["wbl", "FB"], ["wbr", "FB"], ["dm", "DM"], ["mc", "CM"], ["ml", "W"], ["mr", "W"], ["aml", "W"], ["amr", "W"], ["amc", "AMC"], ["stc", "ST"]];
    for (const [k, g] of fam) if ((p.positions[k] ?? 0) >= 15) groups.add(g);
  }
  let best: { group: Group; score: number } | null = null;
  for (const g of groups) {
    const s = groupScore(p.attributes, g);
    if (s != null && (!best || s > best.score)) best = { group: g, score: s };
  }
  return best;
}

// ---------------------------------------------------------------- geschiedenis

/** Alle momentopnamen van één speler in deze save (save en scouting), plus zijn huidige rij als die er is. */
export async function playerHistory(save: Save, uid: number) {
  const db = supabaseAdmin();
  const [hist, now] = await Promise.all([
    db.from("fm_player_history")
      .select("source,in_game_date,name,club_name,age,ca,pa,attributes")
      .eq("save_id", save.id).eq("player_uid", uid).order("in_game_date"),
    db.from("fm_players")
      .select("uid,name,club_name,club_uid,loan_parent_club_uid,age,natural_positions")
      .eq("sync_id", save.current_sync_id!).eq("uid", uid).maybeSingle(),
  ]);
  if (hist.error) throw new Error(hist.error.message);
  if (now.error) throw new Error(now.error.message);
  const current = now.data as {
    uid: number; name: string; club_name: string | null; club_uid: number | null;
    loan_parent_club_uid: number | null; age: number | null; natural_positions: string[] | null;
  } | null;
  const own = !!current && (current.club_uid === save.managed_club_uid || current.loan_parent_club_uid === save.managed_club_uid);
  return { rows: (hist.data ?? []) as HistoryRow[], current, own };
}
