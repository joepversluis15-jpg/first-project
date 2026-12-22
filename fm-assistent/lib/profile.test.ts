import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryAxes, countingAxes, distribution, leagueProfile } from "./profile.ts";
import { ATTR_KEYS } from "./attributes.ts";

const all = (v: number) => Object.fromEntries(ATTR_KEYS.map((k) => [k, v]));

test("category axes: eight FM categories, percentile against the league", () => {
  const league = leagueProfile([all(10), all(12), all(14), all(16)], "ST");
  const axes = categoryAxes({ ...all(12), pace: 20, acceleration: 20 }, league, "ST");
  assert.equal(axes.length, 8);
  const speed = axes.find((a) => a.key === "Speed")!;
  assert.deepEqual([speed.value, speed.pct, speed.parts.length], [20, 100, 2]);
  assert.equal(axes.find((a) => a.key === "Mental")!.pct, 38); // één lager, één gelijk van de vier
});

test("keepers get their own categories", () => {
  const axes = categoryAxes(all(12), leagueProfile([all(12)], "GK"), "GK");
  assert.equal(axes.length, 8);
  assert.ok(axes.some((a) => a.key === "Shot Stopping") && !axes.some((a) => a.key === "Defending"));
});

test("unknown attributes drop the axis; ranges use the middle", () => {
  const league = leagueProfile([all(10), all(14)], "CB");
  assert.deepEqual(categoryAxes({ pace: 12 }, league, "CB"), []);
  const axes = countingAxes({ jumping_reach: { min: 11, max: 13 } }, league, "CB");
  assert.deepEqual(axes, [{ key: "jumping_reach", label: "Jumping Reach", value: 12, pct: 50, parts: [] }]);
  assert.deepEqual(countingAxes(all(12), undefined, "W"), []);
});

test("counting axes start with what matters most on the role", () => {
  const axes = countingAxes(all(12), leagueProfile([all(12)], "ST"), "ST");
  assert.equal(axes.length, 8);
  assert.equal(axes[0].key, "pace");
});

test("distribution counts every starter once", () => {
  const d = distribution([13.2, 13.4, 14.5, 15.99, 16], 14.5)!;
  assert.deepEqual([d.from, d.n, d.counts.reduce((a, b) => a + b, 0)], [13, 5, 5]);
  assert.deepEqual(d.counts, [2, 0, 0, 1, 0, 1, 1]);
  assert.equal(distribution([], NaN), null);
});
