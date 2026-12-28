import { test } from "node:test";
import assert from "node:assert/strict";
import { namesClose, plainText } from "./names.ts";

test("names match despite dropped accents, truncation or case", () => {
  assert.ok(namesClose("Sidiki Chérif", "Sidiki Chrif"));
  assert.ok(namesClose("Laciné Megnan", "Lacin Megnan"));
  assert.ok(namesClose("Josh Stephenson", "Josh Stephe..."));
  assert.ok(namesClose("Aarón Anselmino", "aaron anselmino"));
});

test("different players do not match", () => {
  assert.ok(!namesClose("Mateo Joseph", "Jayden Joseph"));
  assert.ok(!namesClose("Luighi", "Luiz"));
  assert.ok(!namesClose("Rory Wilson", "Rory Watson"));
});

test("zet codes voor bijzondere letters om", () => {
  assert.equal(plainText("Niccol&#242; Pisilli"), "Niccolò Pisilli");
  assert.equal(plainText("Andr&#xE9;"), "André");
  assert.equal(plainText("Brighton &amp; Hove"), "Brighton & Hove");
  assert.equal(plainText("Jake O'Brien"), "Jake O'Brien");
});
