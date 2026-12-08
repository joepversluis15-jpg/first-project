import { test } from "node:test";
import assert from "node:assert/strict";
import { median, stripPoints, wagePoints, wageTrend } from "./charts.ts";
import { WEIGHTS } from "./scoring.ts";

const cb = Object.fromEntries(Object.keys(WEIGHTS.CB).map((k) => [k, 14]));
const own = [{ uid: 1, name: "Eigen", club_name: "Wij", natural_positions: ["DC", "DM"], attributes: { ...cb, ...Object.fromEntries(Object.keys(WEIGHTS.DM).map((k) => [k, 13])), pace: 14, acceleration: 14 } }];
const scouted = [{ uid: 2, name: "Scout", club: "Zij", codes: ["DC"], attributes: { ...Object.fromEntries(Object.keys(WEIGHTS.CB).map((k) => [k, { min: 12, max: 16 }])) } }];

test("score: elke natuurlijke positie een punt, gescout met bereik", () => {
  const pts = stripPoints(own, scouted, "score");
  assert.deepEqual(pts.filter((p) => p.own).map((p) => p.group).sort(), ["CB", "DM"]);
  const s = pts.find((p) => !p.own)!;
  assert.equal(s.group, "CB");
  assert.ok(s.lo < s.x && s.x < s.hi);
  const o = pts.find((p) => p.own && p.group === "CB")!;
  assert.equal(o.lo, o.hi);
});

test("snelheid: Pace + Acceleration, bereik bij de scout", () => {
  const pts = stripPoints(own, scouted, "snelheid");
  assert.equal(pts.find((p) => p.own)!.x, 28);
  const s = pts.find((p) => !p.own)!;
  assert.deepEqual([s.lo, s.x, s.hi], [24, 28, 32]);
});

test("salaris: alleen bekend en groter dan 0, alleen de gekozen positie", () => {
  const pts = stripPoints(own, scouted, "score");
  const w = wagePoints(pts, new Map([[1, 20000], [2, null]]), "CB");
  assert.deepEqual(w.map((p) => p.uid), [1]);
  assert.equal(wagePoints(pts, new Map([[1, 0]]), "CB").length, 0);
});

test("trendlijn: perfect verband geeft r = 1, te weinig punten geen lijn", () => {
  const pts = [1000, 2000, 5000, 10000, 20000].map((wage) => ({ wage, x: 10 + Math.log10(wage) }));
  const t = wageTrend(pts)!;
  assert.ok(Math.abs(t.b - 1) < 1e-9 && Math.abs(t.a - 10) < 1e-9 && Math.abs(t.r - 1) < 1e-9);
  assert.equal(wageTrend(pts.slice(0, 4)), null);
  assert.equal(wageTrend(pts.map((p) => ({ ...p, wage: 5000 }))), null);
});

test("mediaan", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
});
