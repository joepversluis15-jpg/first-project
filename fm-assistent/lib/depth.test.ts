import { test } from "node:test";
import assert from "node:assert/strict";
import { busiest, byLoss, injuryTest, places, seasonEnd } from "./depth.ts";
import { bestEleven, impactWeight, toSpots, type Candidate, type Spot } from "./scoring.ts";

type P = Candidate & { s: Record<string, number> };
const p = (uid: number, s: Record<string, number>): P => ({
  uid, s, attributes: null, positions: Object.fromEntries(Object.keys(s).map((k) => [k === "ST" ? "stc" : k.toLowerCase(), 20])),
});
const score = (x: P, spot: Spot) => x.s[spot.slot] ?? null;
const spots = toSpots(["DC", "DM", "ST"]);
const run = (ps: P[]) => injuryTest(ps, spots, score, bestEleven(ps, spots, score));

test("a direct reserve comes in and the loss is the difference in goals", () => {
  const [dc] = run([p(1, { DC: 15 }), p(2, { DM: 15 }), p(3, { ST: 15 }), p(4, { DC: 13 })]);
  assert.deepEqual([dc.starter!.uid, dc.incoming!.player.uid, dc.incoming!.index, dc.moves], [1, 4, 0, []]);
  assert.ok(Math.abs(dc.loss! - 2 * impactWeight("CB")) < 1e-9);
});

test("a starter can move over while the reserve fills his place", () => {
  const [dc] = run([p(1, { DC: 15 }), p(2, { DM: 15, DC: 14.5 }), p(3, { ST: 15 }), p(4, { DM: 14 })]);
  assert.deepEqual(dc.moves.map((m) => [m.player.uid, m.from, m.to]), [[2, 1, 0]]);
  assert.deepEqual([dc.incoming!.player.uid, dc.incoming!.index], [4, 1]);
});

test("nobody left: loss unknown and sorted first", () => {
  const c = run([p(1, { DC: 15 }), p(2, { DM: 15 }), p(3, { ST: 15 }), p(4, { DC: 5, ST: 5 })]);
  assert.equal(c[1].loss, null);
  assert.equal(c[1].incoming, null);
  assert.equal([...c].sort(byLoss)[0].index, 1);
  assert.deepEqual([busiest(c)!.player.uid, busiest(c)!.count], [4, 2]);
});

test("a spot that is already empty does not spoil the other tests", () => {
  const ps = [p(1, { DC: 15 }), p(3, { ST: 15 }), p(4, { DC: 13 })];
  const c = run(ps);
  assert.equal(c[1].starter, null);
  assert.ok(c[0].loss! > 0);
  assert.equal(places(bestEleven(ps, spots, score)).size, 2);
});

test("season end", () => {
  assert.equal(seasonEnd("2029-09-28"), "2030-06-30");
  assert.equal(seasonEnd("2030-03-01"), "2030-06-30");
});
