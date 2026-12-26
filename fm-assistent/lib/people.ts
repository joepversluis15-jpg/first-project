import "server-only";
import { eligibleFamiliarity, groupScore, rangeScore, ownScore, MIN_FAMILIARITY, type Spot } from "./scoring";
import { futureFromStars } from "./potential";
import { playerFuture, type Analysis, type Player } from "./fm";
import { exact, type Level, type Range } from "./compare";
import { playsOn, priceOf, type Scout } from "./scouted";
import type { PlanPlayer } from "./plan";
import type { RoleKey } from "./tactic";
import { money, shortDate } from "./format";

/** Eigen of gescoute speler in één vorm, zodat je iedereen met iedereen kunt vergelijken. */
export type Person = {
  uid: number; name: string; own: boolean; age: number | null; club: string | null; positions: string[];
  attributes: Record<string, Range>; wage: number | null;
  facts: { waarde: string; salaris: string; contract: string };
  /** null als er te weinig bekend is */
  level: (role: RoleKey) => (Level & { fits: boolean }) | null;
};

export function ownPerson(p: Player): Person {
  return {
    uid: p.uid, name: p.name, own: true, age: p.age, club: p.club_name, positions: p.natural_positions ?? [], attributes: exact(p.attributes), wage: p.wage,
    facts: { waarde: money(p.transfer_value), salaris: money(p.wage), contract: shortDate(p.contract_end) },
    level: (role) => {
      const fits = role.plekken.filter((k) => eligibleFamiliarity(p.positions, k.slot) >= MIN_FAMILIARITY);
      // Kent hij de positie niet, dan tonen we wat zijn attributen waard zijn, met een waarschuwing.
      const scores = fits.length ? fits.map((k) => ownScore(p, k)) : [groupScore(p.attributes, role.group, role.role)];
      const known = scores.filter((s): s is number => s != null);
      if (!known.length) return null;
      const now = Math.max(...known);
      return { low: now, now, high: now, future: playerFuture(p, now), fits: fits.length > 0 };
    },
  };
}

export function scoutPerson(s: Scout): Person | null {
  if (s.player_uid == null) return null;
  return {
    uid: s.player_uid, name: s.name, own: false, age: s.currentAge, club: s.club, positions: s.codes, attributes: s.attributes, wage: s.info?.wage ?? null,
    facts: {
      waarde: priceOf(s).text ?? "–", salaris: s.info?.wage != null ? money(s.info.wage) : s.wage_text ?? "–",
      contract: s.info?.contract_end ? shortDate(s.info.contract_end) : s.contract_text ?? "–",
    },
    level: (role) => {
      const r = rangeScore(s.attributes, role.group, role.role);
      if (!r) return null;
      return {
        low: r.low, now: r.mid, high: r.high, future: futureFromStars(r.mid, s.ca_stars, s.pa_stars, s.currentAge),
        fits: role.plekken.some((k) => playsOn(s, k.slot)),
      };
    },
  };
}

export const people = (a: Analysis, scouted: Scout[]) => ({
  own: [...a.squad, ...a.loanedOut].map(ownPerson).sort((x, y) => x.name.localeCompare(y.name, "nl")),
  scouted: scouted.map(scoutPerson).filter((p): p is Person => p != null).sort((x, y) => x.name.localeCompare(y.name, "nl")),
});

// ---------------------------------------------------------------- transferplan

export function planOwn(a: Analysis): PlanPlayer[] {
  const make = (p: Player, loanedOut: boolean): PlanPlayer => ({
    uid: p.uid, name: p.name, attributes: p.attributes, positions: p.positions,
    now: (s) => ownScore(p, s),
    later: (s) => { const x = ownScore(p, s); return x == null ? null : playerFuture(p, x); },
    hereNow: !loanedOut, hereLater: loanedOut || !p.on_loan,
  });
  return [...a.squad.map((p) => make(p, false)), ...a.loanedOut.map((p) => make(p, true))];
}

const CODE_KEYS: Record<string, string> = { ST: "stc" };

/** Een gescoute speler in je elf: zijn natuurlijke posities gelden als volledig bekend. */
export function planScout(s: Scout, i: number): PlanPlayer {
  const score = (spot: Spot) => (playsOn(s, spot.slot) ? rangeScore(s.attributes, spot.group, spot.role)?.mid ?? null : null);
  return {
    uid: s.player_uid ?? -1 - i, name: s.name, attributes: null,
    positions: Object.fromEntries(s.codes.map((c) => [CODE_KEYS[c] ?? c.toLowerCase(), 20])),
    now: score,
    // Zonder sterren is groei onbekend: dan blijft zijn score gelijk.
    later: (spot) => { const x = score(spot); return x == null ? null : futureFromStars(x, s.ca_stars, s.pa_stars, s.currentAge) ?? x; },
    hereNow: true, hereLater: true,
  };
}
