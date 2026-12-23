import { test } from "node:test";
import assert from "node:assert/strict";
import { trainingFocus } from "./training.ts";

const a = { pace: 12, acceleration: 12, stamina: 14, reflexes: 13 };
const focus = (...x: Parameters<typeof trainingFocus>) => trainingFocus(...x)?.focus ?? null;

test("focus follows position and what he lacks", () => {
  assert.equal(focus(19, "W", a), "Quickness");
  assert.equal(focus(19, "CB", a), "Resistance");
  assert.equal(focus(19, "CB", { ...a, pace: 9 }), "Quickness");
  assert.equal(focus(19, "FB", { ...a, stamina: 11 }), "Endurance");
  assert.equal(focus(19, "ST", { ...a, pace: 16, acceleration: 15 }), "Chance Conversion");
  assert.equal(focus(19, "GK", a), "Shot Stopping");
  assert.equal(focus(19, "GK", { ...a, reflexes: 15 }), "Agility and Balance");
});

test("no advice for older players or unknown attributes", () => {
  assert.equal(focus(27, "W", a), null);
  assert.equal(focus(19, "W", null), null);
  assert.equal(focus(19, undefined, a), null);
});
