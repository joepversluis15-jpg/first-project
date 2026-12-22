import { test } from "node:test";
import assert from "node:assert/strict";
import { blend, futureFromStars, futureScore, projectCa } from "./potential.ts";

test("growth follows age and never passes PA", () => {
  assert.equal(projectCa(100, 180, 17), 128); // 13 + 7,4 + 7,4
  assert.equal(projectCa(140, 145, 20), 145);
  assert.equal(projectCa(130, 170, 30), 130);
  assert.equal(projectCa(150, 140, 20), 150); // PA onder CA: niet achteruit
});

test("a young talent gains, a player at his ceiling does not, a veteran declines", () => {
  assert.ok(futureScore(13, 110, 160, 18) > 14);
  assert.equal(futureScore(15, 145, 145, 23), 15);
  assert.ok(futureScore(15, 145, 145, 32) < 15);
  assert.ok(futureScore(15, 145, 145, 29) < 15 && futureScore(15, 145, 145, 29) > futureScore(15, 145, 145, 33));
});

test("scouted potential uses the stars and stays unknown without them", () => {
  assert.ok(futureFromStars(13, 3, 4.5, 19)! > 13);
  assert.equal(futureFromStars(13, 3, null, 19), null);
  assert.equal(futureFromStars(13, 4, 4, 22), 13);
});

test("focus decides how much the future counts", () => {
  assert.equal(blend(14, 16, "nu"), 14);
  assert.ok(blend(14, 16, "balans") < blend(14, 16, "toekomst"));
  assert.equal(blend(14, null, "toekomst"), 14);
});
