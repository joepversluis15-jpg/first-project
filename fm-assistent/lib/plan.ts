// Transferplan: wat doet verkopen en kopen met je beste elf, nu en over drie seizoenen?
import { bestEleven, type Candidate, type Spot, type XiSlot } from "./scoring.ts";

export type PlanPlayer = Candidate & {
  name: string;
  /** score op een plek, null als hij daar niet speelt */
  now: (spot: Spot) => number | null;
  later: (spot: Spot) => number | null;
  /** speelt nu bij je (dus geen verhuurde speler) */
  hereNow: boolean;
  /** is er over drie jaar nog (dus geen huurling) */
  hereLater: boolean;
};

export type PlanSide = { xi: XiSlot<PlanPlayer>[]; strength: number };
const places = (xi: XiSlot<PlanPlayer>[]) => new Map(xi.flatMap((x, i) => (x.player ? [[x.player.uid, i] as const] : [])));
const side = (players: PlanPlayer[], spots: Spot[], key: "now" | "later", current?: Map<number, number>): PlanSide => {
  const xi = bestEleven(players, spots, (p, s) => p[key](s), current);
  return { xi, strength: xi.reduce((t, x) => t + x.value, 0) };
};

export function planEffect(own: PlanPlayer[], out: Set<number>, incoming: PlanPlayer[], spots: Spot[], current?: Map<number, number>) {
  const after = [...own.filter((p) => !out.has(p.uid)), ...incoming];
  const before = side(own.filter((p) => p.hereNow), spots, "now", current);
  const beforeLater = side(own.filter((p) => p.hereLater), spots, "later", current);
  return {
    before, beforeLater,
    after: side(after.filter((p) => p.hereNow), spots, "now", places(before.xi)),
    afterLater: side(after.filter((p) => p.hereLater), spots, "later", places(beforeLater.xi)),
  };
}

/**
 * Spelers die je kunt missen: niet in de beste elf (nu of later), en op geen enkele plek de eerste reserve.
 * Zo raadt het plan nooit iemand aan die een gat achterlaat.
 */
export function spare(own: PlanPlayer[], spots: Spot[], current?: Map<number, number>): PlanPlayer[] {
  const { before, beforeLater } = planEffect(own, new Set(), [], spots, current);
  const keep = new Set([...before.xi, ...beforeLater.xi].map((x) => x.player?.uid));
  const taken = new Set(before.xi.map((x) => x.player?.uid));
  for (const spot of spots) {
    const best = own.filter((p) => p.hereNow && !taken.has(p.uid) && p.now(spot) != null).sort((a, b) => b.now(spot)! - a.now(spot)!)[0];
    if (best) { keep.add(best.uid); taken.add(best.uid); }
  }
  return own.filter((p) => p.hereLater && !keep.has(p.uid));
}
