import { test } from "node:test";
import assert from "node:assert/strict";
import { isBehind } from "./sync-status.ts";

const now = new Date("2026-12-08T10:00:00Z");

test("save na de laatste sync, ouder dan 5 minuten: achter", () => {
  assert.equal(isBehind(new Date("2026-12-07T21:13:50Z"), "2026-12-07T19:00:17Z", now), true);
});

test("save vóór de laatste sync: bij", () => {
  assert.equal(isBehind(new Date("2026-12-07T21:13:50Z"), "2026-12-08T09:16:01Z", now), false);
});

test("save net weggeschreven: sync krijgt nog even de tijd", () => {
  assert.equal(isBehind(new Date("2026-12-08T09:58:00Z"), "2026-12-07T19:00:17Z", now), false);
});

test("nooit gesynct: achter", () => {
  assert.equal(isBehind(new Date("2026-12-07T21:13:50Z"), null, now), true);
});
