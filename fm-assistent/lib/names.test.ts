import { test } from "node:test";
import assert from "node:assert/strict";
import { namesClose } from "./names.ts";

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
