import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GROUPS,
  bestEleven,
  groupScore,
  groupsForPositions,
  impactWeight,
  rangeScore,
  type Candidate,
} from "./scoring.ts";

const flat = (v: number) => Object.fromEntries(
  ["pace", "acceleration", "stamina", "strength", "anticipation", "jumping_reach", "finishing",
   "dribbling", "agility", "reflexes", "aerial_reach", "concentration", "work_rate", "balance"].map((k) => [k, v]),
);

test("score of identical attributes equals that attribute", () => {
  for (const g of GROUPS) assert.equal(groupScore(flat(14), g), 14);
});

test("striker score weights pace more than finishing", () => {
  const fast = { ...flat(12), pace: 18 };
  const finisher = { ...flat(12), finishing: 18 };
  assert.ok(groupScore(fast, "ST")! > groupScore(finisher, "ST")!);
});

test("goalkeeper score uses agility and reflexes, not pace", () => {
  const a = { ...flat(12), pace: 20 };
  assert.equal(groupScore(a, "GK"), 12);
});

test("missing key attributes give null", () => {
  assert.equal(groupScore({ pace: 15 }, "ST"), null);
});

test("impact weight is the sum of position weights in goal difference", () => {
  // ST (Purity): 0.90 + 0.73 + 0.70 + 0.37 + 0.34 + 0.27
  assert.ok(Math.abs(impactWeight("ST") - 3.31) < 1e-9);
  assert.ok(impactWeight("GK") > 0 && impactWeight("DM") > 0);
});

test("positions map to groups", () => {
  assert.deepEqual(groupsForPositions(["DL", "WBL"]), ["FB"]);
  assert.deepEqual(groupsForPositions(["AMR", "ST"]), ["W", "ST"]);
  assert.deepEqual(groupsForPositions(["MC", "DM", "AMC"]), ["CM", "DM", "AMC"]);
});

test("range score gives low, mid and high from scouted ranges", () => {
  const r = rangeScore(
    { pace: { min: 12, max: 16 }, acceleration: 14, stamina: 14, anticipation: 14, jumping_reach: 14, finishing: 14 },
    "ST",
  )!;
  assert.ok(r.low < r.mid && r.mid < r.high);
  assert.equal(r.coverage, 1);
});

test("best eleven fills each slot with an eligible player and maximises impact", () => {
  const pos = (keys: Record<string, number>) => ({ gk: 1, dl: 1, dc: 1, dr: 1, dm: 1, ml: 1, mc: 1, mr: 1, aml: 1, amc: 1, amr: 1, stc: 1, wbl: 1, wbr: 1, ...keys });
  const players: Candidate[] = [
    { uid: 1, attributes: flat(15), positions: pos({ gk: 20 }) },
    { uid: 2, attributes: flat(10), positions: pos({ gk: 20 }) },
    { uid: 3, attributes: flat(16), positions: pos({ stc: 20, amc: 18 }) },
    { uid: 4, attributes: flat(12), positions: pos({ stc: 20, amc: 20 }) },
  ];
  const xi = bestEleven(players, ["GK", "AMC", "ST"]);
  assert.equal(xi[0].player?.uid, 1);
  // The better player goes to ST, where the weights (impact) are highest.
  assert.equal(xi[2].player?.uid, 3);
  assert.equal(xi[1].player?.uid, 4);
});

test("best eleven leaves a slot empty when nobody has 15+ familiarity", () => {
  const players: Candidate[] = [
    { uid: 1, attributes: flat(15), positions: { gk: 12 } },
  ];
  const xi = bestEleven(players, ["GK"]);
  assert.equal(xi[0].player, null);
});

test("Trinity wing slot needs both M(R) and D/WB(R) familiarity", async () => {
  const { slotFamiliarity, FORMATIONS, SLOT_LABEL } = await import("./scoring.ts");
  assert.equal(slotFamiliarity({ mr: 16, dr: 20 }, "MWBR"), 16);
  assert.equal(slotFamiliarity({ mr: 13, dr: 20 }, "MWBR"), 13); // Joseph: MR 13 -> niet 15+
  assert.equal(slotFamiliarity({ ml: 15, wbl: 18, dl: 10 }, "MWBL"), 15);
  assert.equal(slotFamiliarity({ ml: 20, dl: 1 }, "MWBL"), 1); // Mavididi kan niet als back
  assert.deepEqual(FORMATIONS["3-1-3-3 Trinity"], ["GK", "DC", "DC", "DC", "DM", "MWBR", "MC", "MWBL", "ST", "ST", "ST"]);
  assert.equal(SLOT_LABEL.MWBR, "M/WB R");
});

test("best eleven picks a full-back for a Trinity wing slot; the M familiarity is only a warning", async () => {
  const { bestEleven, wingWarning } = await import("./scoring.ts");
  const fb = { uid: 1, attributes: flat(14), positions: { dr: 20, mr: 13 } };
  const winger = { uid: 2, attributes: flat(11), positions: { dr: 1, mr: 20 } };
  const xi = bestEleven([fb, winger], ["MWBR"]);
  assert.equal(xi[0].player?.uid, 1);
  assert.equal(wingWarning(fb.positions, "MWBR"), "MR 13");
  assert.equal(wingWarning({ dr: 20, mr: 16 }, "MWBR"), null);
  assert.equal(wingWarning({ dr: 20 }, "DR"), null);
});

test("natural positions from a scout report fit formation slots", async () => {
  const { codesFitSlot } = await import("./scoring.ts");
  assert.equal(codesFitSlot(["DR"], "MWBR"), "ja");
  assert.equal(codesFitSlot(["WBR", "MR"], "MWBR"), "ja");
  assert.equal(codesFitSlot(["MR"], "MWBR"), "nee"); // geen back
  assert.equal(codesFitSlot(["DL"], "MWBL"), "ja");
  assert.equal(codesFitSlot(["ST"], "ST"), "ja");
  assert.equal(codesFitSlot(["AMC"], "ST"), "nee");
  assert.equal(codesFitSlot(["DM", "MC"], "MC"), "ja");
  assert.equal(codesFitSlot([], "DC"), "onbekend");
});
