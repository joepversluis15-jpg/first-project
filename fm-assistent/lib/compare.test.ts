import { test } from "node:test";
import assert from "node:assert/strict";
import { attrLines, better, conclusion, exact, goalDiff } from "./compare.ts";
import { WEIGHTS, impactWeight } from "./scoring.ts";

const r = (min: number, max = min) => ({ min, max });

test("better per attribute", () => {
  assert.equal(better(r(12), r(13, 15)), "b");
  assert.equal(better(r(16), r(13, 15)), "a");
  assert.equal(better(r(14), r(13, 15)), "onzeker");
  assert.equal(better(r(13, 15), r(13, 15)), "onzeker");
  assert.equal(better(r(14), r(14)), "gelijk");
  assert.equal(better(r(14), null), "onbekend");
});

test("attribute lines: every weight of the position, heaviest first", () => {
  const lines = attrLines("ST", null, exact({ pace: 15 }), { pace: r(16, 17) });
  assert.equal(lines.length, Object.keys(WEIGHTS.ST).length);
  assert.equal(lines.find((l) => l.key === "pace")!.better, "b");
  assert.ok(lines.every((l, i) => i === 0 || lines[i - 1].weight >= l.weight));
});

const level = (name: string, now: number, future: number | null, spread = 0) => ({ name, now, low: now - spread, high: now + spread, future });

test("goal difference uses the weight of the role", () => {
  assert.equal(goalDiff("CB", null, level("A", 12, null), level("B", 13, null)), impactWeight("CB"));
});

test("conclusion in words", () => {
  assert.equal(conclusion(level("A", 15, 15), level("B", 13, 14)), "A is nu beter, en blijft dat over drie jaar.");
  assert.equal(conclusion(level("A", 15, 15), level("B", 13, 16)), "A is nu beter, maar over drie jaar is B beter.");
  assert.equal(conclusion(level("A", 15, 15), level("B", 15.1, 15.2)), "Ze zijn nu ongeveer even goed, en over drie jaar ook.");
  assert.equal(conclusion(level("A", 14, 15), level("B", 14.5, null, 1)), "B is nu waarschijnlijk beter. Van B is de potentie niet bekend.");
});
