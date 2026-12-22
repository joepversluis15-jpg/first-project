// Blessuretest: haal om de beurt één basisspeler weg, stel de rest opnieuw op en kijk wat dat kost.
import { bestEleven, type Candidate, type Spot, type XiSlot } from "./scoring.ts";

export type Cover<P> = {
  /** nummer in de lijst met plekken */
  index: number;
  starter: P | null;
  /** wie er vanaf de bank in komt, en op welke plek (dat hoeft niet de open plek te zijn) */
  incoming: { player: P; index: number; score: number } | null;
  /** basisspelers die daarvoor opschuiven */
  moves: { player: P; from: number; to: number }[];
  /** verlies aan doelsaldo per seizoen; null als een plek leeg blijft */
  loss: number | null;
};

const strength = <P extends Candidate>(xi: XiSlot<P>[]) => xi.reduce((s, x) => s + x.value, 0);
export const places = <P extends Candidate>(xi: XiSlot<P>[]) =>
  new Map(xi.flatMap((x, i) => (x.player ? [[x.player.uid, i] as const] : [])));

export function injuryTest<P extends Candidate>(
  players: P[], spots: Spot[], scoreOf: (p: P, s: Spot) => number | null, base: XiSlot<P>[],
): Cover<P>[] {
  const before = places(base);
  const holes = base.filter((x) => !x.player).length;
  return base.map(({ player: starter }, index) => {
    if (!starter) return { index, starter: null, incoming: null, moves: [], loss: null };
    const after = bestEleven(players.filter((p) => p.uid !== starter.uid), spots, scoreOf, before);
    const at = after.flatMap((x, to) => (x.player ? [{ player: x.player, to, score: x.score! }] : []));
    const fresh = at.find((x) => !before.has(x.player.uid));
    return {
      index, starter,
      incoming: fresh ? { player: fresh.player, index: fresh.to, score: fresh.score } : null,
      moves: at.flatMap(({ player, to }) => {
        const from = before.get(player.uid);
        return from != null && from !== to ? [{ player, from, to }] : [];
      }),
      loss: after.filter((x) => !x.player).length > holes ? null : Math.max(0, strength(base) - strength(after)),
    };
  });
}

/** Grootste probleem eerst: eerst plekken die leeg blijven, dan het meeste verlies. */
export const byLoss = <P>(a: Cover<P>, b: Cover<P>) => (b.loss ?? Infinity) === (a.loss ?? Infinity) ? 0 : (b.loss ?? Infinity) - (a.loss ?? Infinity);

/** De reserve die bij de meeste blessures moet invallen. */
export function busiest<P extends Candidate>(covers: Cover<P>[]): { player: P; count: number } | null {
  const n = new Map<number, { player: P; count: number }>();
  for (const { incoming } of covers) {
    if (!incoming) continue;
    const hit = n.get(incoming.player.uid);
    if (hit) hit.count++;
    else n.set(incoming.player.uid, { player: incoming.player, count: 1 });
  }
  return [...n.values()].sort((a, b) => b.count - a.count)[0] ?? null;
}

/** 30 juni van het lopende seizoen. */
export function seasonEnd(today: string): string {
  const [y, m] = today.split("-").map(Number);
  return `${m >= 7 ? y + 1 : y}-06-30`;
}
