import { test } from "node:test";
import assert from "node:assert/strict";
import { output } from "./output.ts";

const s = { minutes: 900, goals: 0, assists: 0, xg: 0, npxg: 0, xa: 0, rating: null, conceded: 0, xg_prevented: 0 };

test("too few minutes says nothing", () => {
  assert.deepEqual(output({ ...s, minutes: 300, goals: 5, xg: 1 }, false, 7), []);
  assert.deepEqual(output(null, false, 7), []);
});

test("goals against xG", () => {
  assert.match(output({ ...s, goals: 6, xg: 3 }, false, null)[0], /reken op minder/);
  assert.match(output({ ...s, goals: 1, xg: 4 }, false, null)[0], /komen waarschijnlijk nog/);
  assert.match(output({ ...s, goals: 3, xg: 3.2 }, false, null)[0], /mag verwachten/);
});

test("keepers on prevented goals, everybody on rating", () => {
  assert.deepEqual(output({ ...s, xg_prevented: -2.4 }, true, null), ["Liet 2,4 doelpunten meer door dan verwacht."]);
  assert.deepEqual(output({ ...s, rating: 7.3 }, false, 7), ["Gemiddeld cijfer 7,30, boven je andere spelers op zijn positie (7,00)."]);
});
