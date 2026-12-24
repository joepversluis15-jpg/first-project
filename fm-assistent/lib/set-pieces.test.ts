import assert from "node:assert/strict";
import { test } from "node:test";
import { JOBS, SITUATIONS, ZAZ_DEFEND, cornerPlan, defendPlan, foot, present, rank, type Man } from "./set-pieces.ts";

const KEYS = [...new Set(Object.values(JOBS).flatMap((j) => Object.keys(j.weights)))];
const man = (uid: number, over: Record<string, number> = {}, gk = false): Man => ({
  uid, name: `P${uid}`, attributes: { ...Object.fromEntries(KEYS.map((k) => [k, 10])), ...over }, positions: { gk: gk ? 20 : 1 }, left_foot: 8, right_foot: 20,
});

test("gewichten per taak tellen op tot 1 en elke situatie staat er één keer", () => {
  for (const [k, j] of Object.entries(JOBS)) assert.ok(Math.abs(Object.values(j.weights).reduce((a, b) => a + b, 0) - 1) < 1e-9, k);
  assert.equal(new Set(SITUATIONS.map((s) => s.id)).size, 10);
  assert.equal(SITUATIONS.filter((s) => s.attack).length, 5);
});

test("ranglijst: beste eerst, zonder keepers en zonder spelers met onbekende attributen", () => {
  const list = rank([man(1), man(2, { corners: 18 }), man(3, { corners: 20 }, true), { ...man(4), attributes: null }], "corner");
  assert.deepEqual(list.map((x) => x.p.uid), [2, 1]);
});

test("voorkeursvoet", () => {
  assert.equal(foot({ left_foot: 20, right_foot: 8 }), "links");
  assert.equal(foot({ left_foot: 15, right_foot: 20 }), "beide");
  assert.equal(foot({ left_foot: null, right_foot: null }), null);
});

const eleven = () => [
  man(0, {}, true), man(1, { corners: 18 }), man(2, { pace: 18, acceleration: 18 }), man(3, { pace: 17, acceleration: 17 }),
  man(4, { passing: 17, technique: 17 }), man(5, { passing: 16, technique: 16 }), ...[6, 7, 8, 9, 10].map((n) => man(n, { jumping_reach: 10 + n, pace: 19, acceleration: 19 })),
];

test("corner: ieder één taak en snelle koppers blijven in de zestien", () => {
  const c = cornerPlan(eleven())!;
  assert.equal(c.taker.uid, 1);
  assert.deepEqual(c.back.map((p) => p.uid), [2, 3]);
  assert.deepEqual(c.edge.map((p) => p.uid), [4, 5]);
  assert.deepEqual(c.box.map((p) => p.uid), [10, 9, 8, 7, 6]);
  assert.equal(cornerPlan(eleven().slice(0, 9)), null);
});

test("verdedigen: negen plekken, de snelle slechte kopper blijft op de rand", () => {
  const d = defendPlan(eleven())!;
  assert.equal(d.box.length, ZAZ_DEFEND.length);
  assert.equal(d.box[0].uid, 10);
  assert.equal(d.out.uid, 2);
});

test("bestanden in de map herkennen", () => {
  assert.deepEqual([...present(["Knap A15.fmf", "ZaZ - Set Pieces 1.0.fmf", "config.xml"])], ["A15", "ZaZ"]);
  assert.ok(present(["best_of_set_pieces.fmf"]).has("best"));
});
