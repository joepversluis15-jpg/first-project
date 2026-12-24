import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { focusOf, goalsOn, pctOn, type Analysis, type Save } from "./fm";
import { SECOND_POSITION, codesFitSlot, codesFromText, explain, rangeScore, type Reason } from "./scoring";
import { blend, futureFromStars } from "./potential";
import { cleanMoney, parseMoney, verdict, type Verdict } from "./verdict";
import { phasesOf, type Plek, type RoleKey } from "./tactic";
import { percentile } from "./scoring";

type Range = { min: number; max: number };
type Row = {
  id: string; player_uid: number | null; name: string; club_name: string | null; age: number | null; position: string | null;
  ca_stars: number | null; pa_stars: number | null; recommendation: string | null; attributes: Record<string, Range>;
  value_text: string | null; asking_text: string | null; wage_text: string | null; contract_text: string | null; notes: string | null;
  updated_at: string; extra: { positions?: string[] } | null; shortlist: boolean; my_note: string | null;
};
/** Uit de save alleen wat niets zegt over kwaliteit: nooit attributen, CA of PA van spelers van andere clubs. */
type SaveInfo = {
  uid: number; club_uid: number | null; club_name: string | null; age: number | null; natural_positions: string[] | null;
  wage: number | null; contract_end: string | null;
};

export type Scout = Row & { info: SaveInfo | null; club: string | null; codes: string[]; currentAge: number | null };

export async function loadScouted(save: Save): Promise<Scout[]> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("fm_scouted").select("*").eq("save_id", save.id).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  const info = new Map<number, SaveInfo>();
  const uids = rows.map((r) => r.player_uid).filter((u): u is number => u != null);
  if (uids.length) {
    const { data: ps, error: e2 } = await db.from("fm_players")
      .select("uid,club_uid,club_name,age,natural_positions,wage,contract_end").eq("sync_id", save.current_sync_id!).in("uid", uids);
    if (e2) throw new Error(e2.message);
    for (const p of (ps ?? []) as SaveInfo[]) info.set(p.uid, p);
  }
  return rows
    .map((r) => {
      const i = r.player_uid != null ? info.get(r.player_uid) ?? null : null;
      const seen = [...new Set([...(r.extra?.positions ?? []), ...codesFromText(r.position)])];
      return {
        ...r, info: i, club: i?.club_name ?? r.club_name, currentAge: i?.age ?? r.age,
        codes: seen.length ? seen : i?.natural_positions ?? [],
      };
    })
    .filter((r) => r.info?.club_uid !== save.managed_club_uid); // inmiddels van jou: staat bij Selectie
}

export type ScoutRating = {
  role: RoleKey; plek: Plek;
  now: number; low: number; high: number; future: number | null; total: number; pct: number | null;
  /** deel van de weging dat je scouts kennen, 0-1 */
  coverage: number;
  verdict: Verdict;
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

/** Score op elke rol van je tactiek die hij van nature speelt, beste eerst. */
export function rateScout(s: Scout, a: Analysis): ScoutRating[] {
  const focus = focusOf(a.save);
  const inXi = new Set(a.own.xi.map((x) => x.player?.uid));
  return a.roles
    .flatMap((role): ScoutRating[] => {
      if (!role.plekken.some((p) => codesFitSlot(s.codes, p.slot) === "ja")) return [];
      const { plek, x } = starterOn(a, role);
      const r = rangeScore(s.attributes, plek.group, plek.role);
      if (!r) return [];
      const future = futureFromStars(r.mid, s.ca_stars, s.pa_stars, s.currentAge);
      const mine = a.rated.find((q) => q.p.uid === x.player?.uid);
      // Een huurling is over drie jaar weg: zijn toekomst telt niet als norm.
      const starter = mine && x.score != null ? { now: x.score, future: mine.p.on_loan ? x.score : mine.spots.get(plek.n)?.future ?? x.score } : null;
      const reserve = Math.max(0, ...a.rated.filter((q) => !inXi.has(q.p.uid) && q.kind !== "verhuurd").map((q) => q.spots.get(plek.n)?.now ?? 0)) || null;
      const second = SECOND_POSITION[plek.slot];
      return [{
        missing: second && !s.codes.includes(second) ? second : null,
        role, plek, now: r.mid, low: r.low, high: r.high, coverage: r.coverage, future, total: blend(r.mid, future, focus),
        pct: pctOn(a.comparisons.find((c) => c.plek === plek)!, r.mid),
        verdict: verdict({ now: r.mid, future }, starter, reserve, focus),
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
  const fits = a.plekken.some((p) => codesFitSlot(s.codes, p.slot) === "ja");
  return fits ? "te weinig attributen bekend, maak een screenshot van zijn profiel" : `${s.codes.join(", ")} zit niet in je tactiek`;
}

export const priceOf = (s: Scout) => ({
  text: cleanMoney(s.asking_text) ?? cleanMoney(s.value_text),
  amount: parseMoney(s.asking_text) ?? parseMoney(s.value_text),
});
