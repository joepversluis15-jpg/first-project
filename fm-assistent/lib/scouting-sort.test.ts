import assert from "node:assert/strict";
import { test } from "node:test";
import { sortScore } from "../app/(main)/scouting/types.ts";

test("the scouting list sorts on the score you see, not on the gain per position", () => {
  const am = { now: 15.6, future: 16.0, total: 15.8 }, cb = { now: 15.7, future: 16.9, total: 16.3 }, open = { now: 15.1, future: null, total: 15.1 };
  assert.deepEqual([am, cb].sort((x, y) => sortScore(y, "later")! - sortScore(x, "later")!), [cb, am]);
  assert.equal(sortScore(am, "nu"), 15.6);
  assert.equal(sortScore(am, "samen"), 15.8);
  assert.equal(sortScore(open, "later"), null);
});
