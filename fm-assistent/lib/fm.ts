import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { supabaseAdmin } from "./supabase/admin";
import type { HistoryRow } from "./history";
import {
  DEFAULT_FORMATION,
  FORMATIONS,
  bestEleven,
  groupScore,
  groupsForPositions,
  impactWeight,
  percentile,
  quantile,
  type Group,
  type Slot,
  type XiSlot,
} from "./scoring";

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
  settings: { formation?: string; competition_id?: number };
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
  reputation_current: number | null;
};

const PLAYER_COLS =
  "uid,name,age,club_uid,club_name,team_slot,ca,pa,natural_positions,positions,attributes,personality,transfer_value,wage,contract_end,squad_status,on_loan,loan_parent_club_uid,loan_parent_club_name,loan_end,sharpness,condition,reputation_current";

// Competitie-id's uit de FM27-database (de save zelf bewaart geen namen).
const COMPETITION_NAMES: Record<number, string> = {
  7: "Premier League",
  8: "Championship",
  9: "League One",
  10: "League Two",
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
  return (data ?? []) as Save[];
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

export type SlotComparison = {
  index: number;
  slot: Slot;
  group: Group;
  mine: XiSlot<Player>;
  leagueScores: number[];
  median: number;
  p75: number;
  best: number;
  pct: number | null;
  gainToP75: number; // doelsaldo/seizoen
};

export type Analysis = {
  save: Save;
  formation: string;
  slots: Slot[];
  competition: Competition;
  competitionReason: string;
  competitions: Competition[];
  clubs: ClubXi[]; // gesorteerd op sterkte, inclusief jij
  own: ClubXi;
  ownRank: number;
  slotComparisons: SlotComparison[];
  /** startersscores per groep in de competitie (exclusief jij), voor percentielen */
  groupScores: Record<Group, number[]>;
  squad: Player[];
  loanedOut: Player[];
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function clubXi(uid: number, name: string, isOwn: boolean, players: Player[], slots: Slot[], standing: Standing | null): ClubXi {
  const xi = bestEleven(players, slots);
  return {
    club_uid: uid, name, isOwn, xi, standing,
    strength: xi.reduce((s, x) => s + x.value, 0),
    avgScore: avg(xi.filter((x) => x.score != null).map((x) => x.score!)),
  };
}

/** De hele analyse, per sync + formatie + gekozen competitie één keer uitgerekend. Niet muteren. */
export const analyze = cache((save: Save): Promise<Analysis | null> => {
  const formation = save.settings.formation && FORMATIONS[save.settings.formation] ? save.settings.formation : DEFAULT_FORMATION;
  const key = `analysis:${save.current_sync_id}:${save.managed_club_uid}:${formation}:${save.settings.competition_id ?? "auto"}`;
  return bySync(key, () => runAnalysis(save, formation));
});

async function runAnalysis(save: Save, formation: string): Promise<Analysis | null> {
  const competitionParam = save.settings.competition_id;
  const slots = FORMATIONS[formation];

  const [comps, clubs, { squad, loanedOut }] = await Promise.all([loadCompetitions(save), loadClubs(save), loadSquad(save)]);
  const chosen = comps.find((c) => c.competition_id === competitionParam);
  const def = defaultCompetition(save, comps);
  const competition = chosen ?? def?.comp;
  if (!competition) return null;
  const reason = chosen ? "zelf gekozen" : def!.reason;

  const otherUids = competition.standings.map((r) => r.club_uid).filter((u) => u !== save.managed_club_uid);
  const others = await loadClubPlayers(save, otherUids);
  const byClub = new Map<number, Player[]>();
  for (const p of others) byClub.set(p.club_uid!, [...(byClub.get(p.club_uid!) ?? []), p]);

  const standingOf = (uid: number) => competition.standings.find((r) => r.club_uid === uid) ?? null;
  const own = clubXi(save.managed_club_uid, save.managed_club_name, true, squad, slots, standingOf(save.managed_club_uid));
  const rivals = otherUids.map((u) => clubXi(u, clubs.get(u)?.name ?? `Club ${u}`, false, byClub.get(u) ?? [], slots, standingOf(u)));
  const all = [own, ...rivals].sort((a, b) => b.strength - a.strength);

  const groupScores = {} as Record<Group, number[]>;
  for (const c of rivals) for (const x of c.xi) if (x.score != null) (groupScores[x.group] ??= []).push(x.score);

  const slotComparisons = own.xi.map((mine, index) => {
    const leagueScores = groupScores[mine.group] ?? [];
    const p75 = quantile(leagueScores, 0.75);
    return {
      index, slot: mine.slot, group: mine.group, mine, leagueScores,
      median: quantile(leagueScores, 0.5),
      p75,
      best: leagueScores.length ? Math.max(...leagueScores) : NaN,
      pct: mine.score != null ? percentile(mine.score, leagueScores) : null,
      gainToP75: Math.max(0, (p75 - (mine.score ?? 0)) * impactWeight(mine.group)),
    };
  });

  return {
    save, formation, slots, competition, competitionReason: reason, competitions: comps,
    clubs: all, own, ownRank: all.indexOf(own) + 1, slotComparisons, groupScores, squad, loanedOut,
  };
}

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

// ---------------------------------------------------------------- gescoute spelers

export type ScoutedPlayer = {
  player_uid: number; name: string; club_name: string | null; age: number | null; knowledge: number | null;
  recommendation: string | null; attributes: Record<string, { min: number; max: number }>; value_text: string | null;
  wage_text: string | null; contract_text: string | null; extra: { positions?: string[] } | null;
};
/** Alleen niet-kwaliteitsinfo uit de save, nooit attributen van spelers van andere clubs. */
export type ScoutSaveInfo = {
  uid: number; club_uid: number | null; club_name: string | null; age: number | null;
  natural_positions: string[] | null; wage: number | null; contract_end: string | null; transfer_value: number | null;
};

/**
 * Gescoute spelers die aan de save gekoppeld zijn, met hun huidige club en posities uit de save.
 * club: de huidige club (het rapport kan van voor een transfer zijn). codes: posities uit het
 * rapport, anders uit de save. inCompetition: speelt bij een club in de vergelijkingscompetitie
 * (niet bij jou).
 */
export async function scoutedWithInfo(save: Save, competition: Competition) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("fm_scouted")
    .select("player_uid,name,club_name,age,knowledge,recommendation,attributes,value_text,wage_text,contract_text,extra")
    .eq("save_id", save.id).not("player_uid", "is", null);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ScoutedPlayer[];
  const info = new Map<number, ScoutSaveInfo>();
  if (rows.length) {
    const { data: p, error: e2 } = await db.from("fm_players")
      .select("uid,club_uid,club_name,age,natural_positions,wage,contract_end,transfer_value")
      .eq("sync_id", save.current_sync_id!).in("uid", rows.map((s) => s.player_uid));
    if (e2) throw new Error(e2.message);
    for (const r of (p ?? []) as ScoutSaveInfo[]) info.set(r.uid, r);
  }
  const clubs = new Set(competition.standings.map((s) => s.club_uid));
  clubs.delete(save.managed_club_uid);
  return rows.map((s) => {
    const i = info.get(s.player_uid) ?? null;
    return {
      ...s,
      info: i,
      club: i?.club_name ?? s.club_name,
      codes: s.extra?.positions?.length ? s.extra.positions : i?.natural_positions ?? [],
      inCompetition: i?.club_uid != null && clubs.has(i.club_uid),
    };
  });
}
