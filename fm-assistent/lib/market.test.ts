import { test } from "node:test";
import assert from "node:assert/strict";
import { placeLabels, ticks } from "./market.ts";

test("round axis steps cover the data", () => {
  assert.deepEqual(ticks(0, 86), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(ticks(-0.1, 2.2), [-0.5, 0, 0.5, 1, 1.5, 2, 2.5]);
  assert.ok(ticks(0, 0).length >= 1);
});

test("labels never overlap and stay inside the chart", () => {
  const box = { left: 0, right: 200, top: 0, bottom: 100 };
  const [a, b] = placeLabels([{ x: 50, y: 50, text: "Trubin" }, { x: 190, y: 20, text: "Jeltsch" }], box);
  assert.equal(a!.anchor, "start");
  assert.equal(b!.anchor, "end");
  const crowd = placeLabels(Array.from({ length: 9 }, () => ({ x: 100, y: 50, text: "Carnesecchi" })), box);
  assert.ok(crowd.filter(Boolean).length < 9);
});
