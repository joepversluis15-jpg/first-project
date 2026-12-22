import { test } from "node:test";
import assert from "node:assert/strict";
import { planEffect, spare, type PlanPlayer } from "./plan.ts";
import { toSpots, type Spot } from "./scoring.ts";

const p = (uid: number, pos: string, now: number, later = now, o: Partial<PlanPlayer> = {}): PlanPlayer => {
  const fits = (s: Spot) => (pos === "dc") === (s.slot === "DC");
  return {
  uid, name: `P${uid}`, attributes: null, positions: { [pos]: 20 }, now: (s) => (fits(s) ? now : null), later: (s) => (fits(s) ? later : null), hereNow: true, hereLater: true, ...o,
  };
};
const spots = toSpots(["DC", "ST"]);
const who = (xs: { player: PlanPlayer | null }[]) => xs.map((x) => x.player?.uid ?? null);

test("selling a starter brings in the reserve, a signing takes the spot", () => {
  const own = [p(1, "dc", 15), p(2, "dc", 12), p(3, "stc", 14)];
  const sold = planEffect(own, new Set([1]), [], spots);
  assert.deepEqual(who(sold.before.xi), [1, 3]);
  assert.deepEqual(who(sold.after.xi), [2, 3]);
  assert.ok(sold.after.strength < sold.before.strength);
  const bought = planEffect(own, new Set([1]), [p(9, "dc", 16)], spots);
  assert.deepEqual(who(bought.after.xi), [9, 3]);
  assert.ok(bought.after.strength > bought.before.strength);
});

test("loan players do not count later, loaned-out players only later", () => {
  const own = [p(1, "dc", 15, 15, { hereLater: false }), p(2, "dc", 12, 13), p(3, "dc", 11, 16, { hereNow: false })];
  const e = planEffect(own, new Set(), [], spots);
  assert.deepEqual(who(e.before.xi), [1, null]);
  assert.deepEqual(who(e.beforeLater.xi), [3, null]);
});

test("spare players: never a starter, future starter, first reserve or loan player", () => {
  const own = [p(1, "dc", 15), p(2, "dc", 13), p(3, "dc", 10), p(4, "dc", 9, 18), p(5, "dc", 8, 8, { hereLater: false })];
  assert.deepEqual(spare(own, spots).map((x) => x.uid), [3]);
});
