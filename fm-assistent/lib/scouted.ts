import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { focusOf, goalsOn, pctOn, type Analysis, type Save } from "./fm";
import { SECOND_POSITION, codesFitSlot, explain, rangeScore, scoutCodes, type Reason, type Slot } from "./scoring";
import { blend, scoutFuture, type Scouted } from "./potential";
import { cleanMoney, parseMoney, verdict, type Verdict } from "./verdict";
import { phasesOf, type Plek, type RoleKey } from "./tactic";
import { percentile } from "./scoring";

type Range = { min: number; max: number };
type Row = {
  id: string; player_uid: number | null; name: string; club_name: string | null; age: number | null; position: string | null;
  ca_stars: number | null; pa_stars: number | null; recommendation: string | null; attributes: Record<string, Range>;
  value_text: string | null; asking_text: string | null; wage_text: string | null; contract_text: string | null; notes: string | null;
  updated_at: string; extra: { positions?: string[]; hidden?: string[] } | null; shortlist: boolean; my_note: string | null;
};
/** Uit de save alleen wat niets zegt over kwaliteit. CA en PA staan apart in `ability`; attributen komen nooit mee. */
type SaveInfo = {
  uid: number; club_uid: number | null; club_name: string | null; age: number | null; natural_positions: string[] | null;
  wage: number | null; contract_end: string | null;
};

export type Scout = Row & Scouted & { info: SaveInfo | null; club: string | null; codes: string[] };

export async function loadScouted(save: Save): Promise<Scout[]> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("fm_scouted").select("*").eq("save_id", save.id).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  const info = new Map<number, SaveInfo>();
  const ability = new Map<number, Scouted["ability"]>();
  const uids = rows.map((r) => r.player_uid).filter((u): u is number => u != null);
  if (uids.length) {
    const { data: ps, error: e2 } = await db.from("fm_players")
      .select("uid,club_uid,club_name,age,natural_positions,wage,contract_end,ca,pa").eq("sync_id", save.current_sync_id!).in("uid", uids);
    if (e2) throw new Error(e2.message);
    for (const { ca, pa, ...p } of (ps ?? []) as (SaveInfo & { ca: number | null; pa: number | null })[]) {
      info.set(p.uid, p);
      if (ca != null && pa != null && pa > 0) ability.set(p.uid, { ca, pa });
    }
  }
  return rows
    .map((r) => {
      const i = r.player_uid != null ? info.get(r.player_uid) ?? null : null;
      const seen = scoutCodes(r.position, r.extra?.positions ?? []);
      return {
        ...r, info: i, ability: (r.player_uid != null && ability.get(r.player_uid)) || null, club: i?.club_name ?? r.club_name, currentAge: i?.age ?? r.age,
        codes: seen.length ? seen : i?.natural_positions ?? [],
      };
    })
    .filter((r) => r.info?.club_uid !== save.managed_club_uid); // inmiddels van jou: staat bij Selectie
}

/** Door jou van deze plek gehaald. */
const hiddenOn = (s: Scout, slot: Slot) => s.extra?.hidden?.includes(slot) ?? false;
/** Kan hij hier spelen volgens zijn rapport, en heb jij hem er niet weggehaald? */
export const playsOn = (s: Scout, slot: Slot) => codesFitSlot(s.codes, slot) === "ja" && !hiddenOn(s, slot);
/** Rollen in je tactiek waar jij hem weghaalde. */
export const hiddenRoles = (s: Scout, a: Analysis) => a.roles.filter((r) => codesFitSlot(s.codes, r.plekken[0].slot) === "ja" && hiddenOn(s, r.plekken[0].slot));

export type ScoutRating = {
  role: RoleKey; plek: Plek;
  now: number; low: number; high: number; future: number | null; total: number; pct: number | null;
  /** deel van de weging dat je scouts kennen, 0-1 */
  coverage: number;
  verdict: Verdict;
  /** verschil met jouw zwakste speler op deze rol, nu en over drie jaar; null als daar niemand staat of zijn groei onbekend is */
  gainNow: number | null; gainLater: number | null;
  starter: { uid: number; name: string; now: number } | null;
  /** doelsaldo per seizoen als hij nu je basisspeler vervangt */
  goals: number;
  reasons: Reason[];
  /** positie die hij volgens het rapport niet speelt maar op deze plek wel nodig heeft */
  missing: string | null;
};

/** Jouw zwakste basisspeler (in je beste elf) op deze rol: die zou hij vervangen. */
export function starterOn(a: Analysis, role: RoleKey) {
  return role.plekken
    .map((plek) => ({ plek, x: a.own.xi[a.plekken.indexOf(plek)] }))
    .sort((p, q) => (p.x.score ?? 0) - (q.x.score ?? 0))[0];
}

/** Wie daar over drie jaar jouw zwakste is, volgens je beste elf van dan. Huurlingen zijn dan weg. */
export const laterOn = (a: Analysis, role: RoleKey) =>
  role.plekken.map((plek) => a.futureXi[a.plekken.indexOf(plek)]).sort((p, q) => (p.score ?? 0) - (q.score ?? 0))[0];

/** Score op elke rol van je tactiek die hij van nature speelt, beste eerst. */
export function rateScout(s: Scout, a: Analysis): ScoutRating[] {
  const focus = focusOf(a.save);
  const inXi = new Set(a.own.xi.map((x) => x.player?.uid));
  return a.roles
    .flatMap((role): ScoutRating[] => {
      if (!role.plekken.some((p) => playsOn(s, p.slot))) return [];
      const { plek, x } = starterOn(a, role);
      const r = rangeScore(s.attributes, plek.group, plek.role);
      if (!r) return [];
      const future = scoutFuture(r.mid, s);
      const then = laterOn(a, role).score;
      const starter = x.score != null ? { now: x.score, future: then ?? x.score } : null;
      const reserve = Math.max(0, ...a.rated.filter((q) => !inXi.has(q.p.uid) && q.kind !== "verhuurd").map((q) => q.spots.get(plek.n)?.now ?? 0)) || null;
      const second = SECOND_POSITION[plek.slot];
      return [{
        missing: second && !s.codes.includes(second) ? second : null,
        role, plek, now: r.mid, low: r.low, high: r.high, coverage: r.coverage, future, total: blend(r.mid, future, focus),
        pct: pctOn(a.comparisons.find((c) => c.plek === plek)!, r.mid),
        verdict: verdict({ now: r.mid, future }, starter, reserve, focus),
        gainNow: x.score == null ? null : r.mid - x.score, gainLater: then == null || future == null ? null : future - then,
        starter: x.player && x.score != null ? { uid: x.player.uid, name: x.player.name, now: x.score } : null,
        goals: goalsOn(plek, r.mid - (x.score ?? 1)),
        reasons: explain(s.attributes, a.norms[plek.group] ?? {}, plek.group, plek.role),
      }];
    })
    .sort((p, q) => q.verdict.diff - p.verdict.diff);
}

export type PhaseScore = { codes: string; role: string | null; score: number; pct: number | null; natural: boolean };
export type RoleScore = {
  key: string; label: string; role: string | null; score: number; low: number; high: number; pct: number | null; ip: PhaseScore; oop: PhaseScore;
  /** verschil nu met jouw zwakste basisspeler op deze rol */ starter: string | null; diff: number | null;
};

/** Zijn kale score op elke rol van je tactiek, ook waar hij niet speelt: geen aftrek voor positiekennis. */
export function everyRole(s: Scout, a: Analysis): RoleScore[] {
  const own = new Set(s.codes.map((c) => (c === "STC" ? "ST" : c)));
  return a.roles.flatMap((role): RoleScore[] => {
    const { plek, x } = starterOn(a, role);
    const total = rangeScore(s.attributes, plek.group, plek.role);
    const league = a.comparisons.find((c) => c.plek === plek)!;
    const phase = (i: 0 | 1): PhaseScore | null => {
      const { group, role: r } = phasesOf(plek)[i];
      const v = rangeScore(s.attributes, group, r);
      if (!v) return null;
      const codes = [...new Set(role.plekken.map((p) => phasesOf(p)[i].code))];
      const norm = league.phaseScores[i ? "oop" : "ip"];
      const names = [...new Set(role.plekken.map((p) => (i ? p.oopRole : p.role)).filter((n) => n != null))];
      return { codes: codes.join("/"), role: names.join(" / ") || null, score: v.mid, pct: norm.length ? percentile(v.mid, norm) : null, natural: codes.some((c) => own.has(c)) };
    };
    const ip = phase(0), oop = phase(1);
    if (!total || !ip || !oop) return [];
    return [{
      key: role.key, label: role.label, role: role.role, score: total.mid, low: total.low, high: total.high, pct: pctOn(league, total.mid), ip, oop,
      starter: x.player?.name ?? null, diff: x.score == null ? null : total.mid - x.score,
    }];
  }).sort((p, q) => q.score - p.score);
}

/** Waarom een gescoute speler geen score heeft. */
export function whyUnrated(s: Scout, a: Analysis): string {
  if (!s.codes.length) return "positie onbekend";
  const off = hiddenRoles(s, a);
  if (off.length && !a.plekken.some((p) => playsOn(s, p.slot))) return `door jou weggehaald bij ${off.map((r) => r.label).join(", ")}`;
  const fits = a.plekken.some((p) => playsOn(s, p.slot));
  return fits ? "te weinig attributen bekend, maak een screenshot van zijn profiel" : `${s.codes.join(", ")} zit niet in je tactiek`;
}

export const priceOf = (s: Scout) => ({
  text: cleanMoney(s.asking_text) ?? cleanMoney(s.value_text),
  amount: parseMoney(s.asking_text) ?? parseMoney(s.value_text),
});
