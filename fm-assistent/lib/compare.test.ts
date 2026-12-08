import { test } from "node:test";
import assert from "node:assert/strict";
import { alternatives, attrLines, gdDiff, verdict } from "./compare.ts";
import { WEIGHTS, impactWeight } from "./scoring.ts";

test("oordeel per attribuut", () => {
  assert.equal(verdict(12, { min: 13, max: 15 }), "scout");
  assert.equal(verdict(16, { min: 13, max: 15 }), "eigen");
  assert.equal(verdict(14, { min: 13, max: 15 }), "onzeker");
  assert.equal(verdict(14, { min: 14, max: 14 }), "gelijk");
  assert.equal(verdict(14, null), "onbekend");
  assert.equal(verdict(null, { min: 1, max: 2 }), "onbekend");
});

test("attribuutregels: alle gewichten van de groep, zwaarste eerst", () => {
  const lines = attrLines("ST", { pace: 15 }, { pace: { min: 16, max: 17 } });
  assert.equal(lines.length, Object.keys(WEIGHTS.ST).length);
  assert.equal(lines[0].key, "pace");
  assert.equal(lines[0].verdict, "scout");
  assert.ok(lines.every((l, i) => i === 0 || lines[i - 1].weight >= l.weight));
});

test("doelsaldo: scoreverschil maal de impact van de groep", () => {
  const d = gdDiff("CB", 12, { low: 12, mid: 13, high: 14 });
  assert.equal(d.low, 0);
  assert.equal(d.mid, Math.round(impactWeight("CB") * 100) / 100);
  assert.ok(d.high > d.mid);
});

const full = (v: number) => Object.fromEntries(Object.keys(WEIGHTS.CB).map((k) => [k, { min: v, max: v }]));

test("alternatieven: alleen juiste positie, beter dan jij, hoogste eerst", () => {
  const out = alternatives("CB", 12, [
    { uid: 1, codes: ["DC"], attributes: full(14) },
    { uid: 2, codes: ["DC"], attributes: full(11) },  // slechter
    { uid: 3, codes: ["ST"], attributes: full(16) },  // andere positie
    { uid: 4, codes: ["DC"], attributes: full(15) },
    { uid: 5, codes: ["DC"], attributes: {} },        // te weinig bekend
  ]);
  assert.deepEqual(out.map((x) => x.uid), [4, 1]);
  assert.ok(out[0].gd.mid > 0);
});
