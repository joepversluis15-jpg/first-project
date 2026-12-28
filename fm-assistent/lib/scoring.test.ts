import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GROUPS, bestEleven, groupScore, groupsForPositions, impactWeight, effective, explain, knowledgePenalty, rangeScore, roleWeights, spotScore, toSpots, type Candidate, ownScore, WEIGHTS, retrainScore,
} from "./scoring.ts";

const flat = (v: number) => Object.fromEntries(
  ["pace", "acceleration", "stamina", "strength", "anticipation", "jumping_reach", "finishing",
   "dribbling", "agility", "reflexes", "aerial_reach", "concentration", "work_rate", "balance", "handling"].map((k) => [k, v]),
);

test("score runs from 1 (all 1) to 20 (all 20) and rises in between", () => {
  for (const g of GROUPS) {
    assert.equal(groupScore(flat(1), g), 1);
    assert.equal(groupScore(flat(20), g), 20);
    assert.ok(groupScore(flat(15), g)! > groupScore(flat(14), g)!);
  }
});

test("striker score weights pace more than finishing", () => {
  const fast = { ...flat(12), pace: 18 };
  const finisher = { ...flat(12), finishing: 18 };
  assert.ok(groupScore(fast, "ST")! > groupScore(finisher, "ST")!);
});

test("goalkeeper score uses agility and reflexes, not pace", () => {
  assert.equal(groupScore({ ...flat(12), pace: 20 }, "GK"), groupScore(flat(12), "GK"));
});

test("missing key attributes give null", () => {
  assert.equal(groupScore({ pace: 15 }, "ST"), null);
});

test("a striker and keeper decide more than a defensive midfielder", () => {
  assert.ok(impactWeight("ST") > impactWeight("CB"));
  assert.ok(impactWeight("GK") > impactWeight("DM"));
});

test("impact weight turns a score difference into the goals the attributes are worth", () => {
  const a = flat(12);
  const b = { ...a, strength: 16 }; // Strength heeft geen knik: 4 x 0,19 doelsaldo voor een spits
  const goals = (groupScore(b, "ST")! - groupScore(a, "ST")!) * impactWeight("ST");
  assert.ok(Math.abs(goals - 4 * 0.19) < 0.03);
});

test("positions map to groups", () => {
  assert.deepEqual(groupsForPositions(["DL", "WBL"]), ["FB"]);
  assert.deepEqual(groupsForPositions(["AMR", "ST"]), ["W", "ST"]);
  assert.deepEqual(groupsForPositions(["MC", "DM", "AMC"]), ["CM", "DM", "AMC"]);
});

test("range score gives low, mid and high from scouted ranges", () => {
  const r = rangeScore(
    { ...flat(14), pace: { min: 12, max: 16 } },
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
  const xi = bestEleven(players, toSpots(["GK", "AMC", "ST"]));
  assert.equal(xi[0].player?.uid, 1);
  // The better player goes to ST, where the weights (impact) are highest.
  assert.equal(xi[2].player?.uid, 3);
  assert.equal(xi[1].player?.uid, 4);
});

test("best eleven leaves a slot empty when nobody knows the position well enough", () => {
  const players: Candidate[] = [
    { uid: 1, attributes: flat(15), positions: { gk: 11 } },
  ];
  const xi = bestEleven(players, toSpots(["GK"]));
  assert.equal(xi[0].player, null);
});

test("Trinity wing slot needs both M(R) and D/WB(R) familiarity", async () => {
  const { slotFamiliarity, FORMATIONS, SLOT_LABEL } = await import("./scoring.ts");
  assert.equal(slotFamiliarity({ mr: 16, dr: 20 }, "MWBR"), 16);
  assert.equal(slotFamiliarity({ mr: 13, dr: 20 }, "MWBR"), 13);
  assert.equal(slotFamiliarity({ ml: 15, wbl: 18, dl: 10 }, "MWBL"), 15);
  assert.equal(slotFamiliarity({ ml: 20, dl: 1 }, "MWBL"), 1); // Mavididi kan niet als back
  assert.deepEqual(FORMATIONS["3-1-3-3 Trinity"], ["GK", "DC", "DC", "DC", "DM", "MWBR", "MC", "MWBL", "ST", "ST", "ST"]);
  assert.equal(SLOT_LABEL.MWBR, "M/WB R");
});

test("best eleven picks a full-back for a Trinity wing slot; the M familiarity is only a warning", async () => {
  const { bestEleven, wingWarning } = await import("./scoring.ts");
  const fb = { uid: 1, attributes: flat(14), positions: { dr: 20, mr: 11 } };
  const winger = { uid: 2, attributes: flat(11), positions: { dr: 1, mr: 20 } };
  const xi = bestEleven([fb, winger], toSpots(["MWBR"]));
  assert.equal(xi[0].player?.uid, 1);
  assert.equal(wingWarning(fb.positions, "MWBR"), "MR 11");
  assert.equal(wingWarning({ dr: 20, mr: 16 }, "MWBR"), null);
  assert.equal(wingWarning({ dr: 20 }, "DR"), null);
});

test("position text as FM writes it becomes codes", async () => {
  const { codesFromText } = await import("./scoring.ts");
  assert.deepEqual(codesFromText("M/AM (C)"), ["MC", "AMC"]);
  assert.deepEqual(codesFromText("D/WB (RL), DM, ST (C)"), ["DR", "DL", "WBR", "WBL", "DM", "ST"]);
  assert.deepEqual(codesFromText("D (C) Overlapping Cent..."), ["DC"]);
  assert.deepEqual(codesFromText("GK"), ["GK"]);
  assert.deepEqual(codesFromText("Defender (Centre)"), []);
  assert.deepEqual(codesFromText(null), []);
});

test("FM text beats what the AI made of it, unless the text is cut off", async () => {
  const { scoutCodes } = await import("./scoring.ts");
  assert.deepEqual(scoutCodes("WB (RL), M (L)", ["WBR", "WBL", "ML", "MR"]), ["WBR", "WBL", "ML"]);
  assert.deepEqual(scoutCodes("D (C), DM, M...", ["DC", "DM", "MC"]), ["DC", "DM", "MC"]);
  assert.deepEqual(scoutCodes(null, ["GK"]), ["GK"]);
  assert.deepEqual(scoutCodes("DM, ...", ["DM"], ["DM", "MC"]), ["DM", "MC"]); // smalle kolom in FM: de save weet de rest
  assert.deepEqual(scoutCodes(null, [], ["STC"]), ["ST"]);
  assert.deepEqual(scoutCodes("DM", ["DM"], ["DM", "MC"]), ["DM"]); // volledige tekst gaat voor
});

test("natural positions from a scout report fit formation slots", async () => {
  const { codesFitSlot } = await import("./scoring.ts");
  assert.equal(codesFitSlot(["DR", "DC", "DM"], "MWBR"), "nee"); // centrale verdediger die ook rechtsachter kan
  assert.equal(codesFitSlot(["DR"], "DR"), "ja");
  assert.equal(codesFitSlot(["DR", "MR"], "MWBR"), "ja");
  assert.equal(codesFitSlot(["DR", "WBL"], "MWBR"), "nee"); // verkeerde kant
  assert.equal(codesFitSlot(["WBR", "MR"], "MWBR"), "ja");
  assert.equal(codesFitSlot(["MR"], "MWBR"), "nee"); // geen back
  assert.equal(codesFitSlot(["DL", "WBL"], "MWBL"), "ja");
  assert.equal(codesFitSlot(["ST"], "ST"), "ja");
  assert.equal(codesFitSlot(["AMC"], "ST"), "nee");
  assert.equal(codesFitSlot(["DM", "MC"], "MC"), "ja");
  assert.equal(codesFitSlot([], "DC"), "onbekend");
});

test("thresholds: speed pays more low down, Jumping Reach more high up, Work Rate nothing above 9", () => {
  const step = (k: string, v: number) => effective(k, v + 1) - effective(k, v);
  assert.ok(step("pace", 9) > step("pace", 16));
  assert.ok(step("jumping_reach", 5) < step("jumping_reach", 14));
  assert.ok(step("stamina", 2) > step("stamina", 12));
  assert.ok(step("work_rate", 5) > 0);
  assert.equal(step("work_rate", 12), 0);
});

test("roles shift the weights: an overlapping centre-back needs more Pace than a ball-playing one", () => {
  const ocb = roleWeights("CB", "Overlapping Centre-Back");
  const bpd = roleWeights("CB", "Ball-Playing Centre-Back");
  assert.ok(ocb.pace > bpd.pace);
  assert.ok(bpd.acceleration > ocb.acceleration);
  const runner = { ...flat(12), pace: 18 };
  assert.ok(groupScore(runner, "CB", "Overlapping Centre-Back")! > groupScore(runner, "CB", "Ball-Playing Centre-Back")!);
});

test("a role never moves a weight by more than 30%, and an untested role keeps the position weights", () => {
  for (const role of ["Channel Forward", "Poacher", "Deep-Lying Forward"]) {
    for (const [k, w] of Object.entries(roleWeights("ST", role))) {
      const base = roleWeights("ST")[k];
      assert.ok(w >= base * 0.7 - 1e-9 && w <= base * 1.3 + 1e-9, `${role} ${k}`);
    }
  }
  assert.deepEqual(roleWeights("FB", "Winger"), roleWeights("FB"));
});

test("position knowledge lowers the score on a spot, a lot for a keeper", () => {
  const spot = toSpots(["DC"])[0];
  const natural = spotScore({ attributes: flat(14), positions: { dc: 20 } }, spot)!;
  const learning = spotScore({ attributes: flat(14), positions: { dc: 15 } }, spot)!;
  assert.equal(natural, groupScore(flat(14), "CB"));
  assert.ok(learning < natural && natural - learning < 1);
  assert.ok(knowledgePenalty(15, "GK") > knowledgePenalty(15, "CB"));
  assert.equal(knowledgePenalty(16, "CB"), 0);
  assert.equal(knowledgePenalty(5, "CB"), knowledgePenalty(10, "CB"));
  assert.ok(knowledgePenalty(16, "ST") > 0);
});

test("explanation compares with the average starter and puts the biggest difference first", () => {
  const why = explain({ ...flat(13), jumping_reach: 17, pace: 12 }, flat(13), "CB");
  assert.equal(why[0].key, "jumping_reach");
  assert.ok(why[0].goals > 0);
  assert.ok(why.find((r) => r.key === "pace")!.goals < 0);
  assert.equal(why.find((r) => r.key === "stamina")!.goals, 0);
});

test("the best eleven keeps your current spots when the difference is noise", () => {
  const spots = toSpots(["DC", "DC"]);
  const make = (uid: number) => ({ uid, attributes: null, positions: { dc: 20 } });
  const score = new Map([[1, 15], [2, 15.1], [3, 15.05], [4, 16]]);
  const pick = (uids: number[], current?: Map<number, number>) => bestEleven(uids.map(make), spots, (p) => score.get(p.uid)!, current).map((x) => x.player!.uid);
  assert.deepEqual(pick([3, 2, 1], new Map([[1, 0], [2, 1]])), [1, 2]);
  assert.deepEqual(pick([3, 2, 1, 4], new Map([[1, 0], [2, 1]])), [4, 2]);
});

test("a wing spot needs both positions, for your own players only", () => {
  const attributes = Object.fromEntries(Object.keys(WEIGHTS.FB).map((k) => [k, 14]));
  const spot = toSpots(["MWBR"])[0];
  const both = { attributes, positions: { dr: 20, wbr: 20, mr: 20 } };
  const back = { attributes, positions: { dr: 20, wbr: 20, mr: 10 } };
  assert.equal(ownScore(both, spot), spotScore(both, spot));
  assert.ok(ownScore(back, spot)! < ownScore(both, spot)!);
  assert.equal(spotScore(back, spot), spotScore(both, spot));
  const dc = toSpots(["DC"])[0];
  const cb = { attributes: Object.fromEntries(Object.keys(WEIGHTS.CB).map((k) => [k, 14])), positions: { dc: 18 } };
  assert.equal(ownScore(cb, dc), spotScore(cb, dc));
});

test("a DM who defends as centre-back: jumping reach counts more, and he needs both positions", () => {
  const spot = toSpots(["DMCB"])[0];
  assert.ok(WEIGHTS["DM/CB"].jumping_reach > WEIGHTS.DM.jumping_reach && WEIGHTS["DM/CB"].jumping_reach < WEIGHTS.CB.jumping_reach);
  const attributes = Object.fromEntries(Object.keys(WEIGHTS["DM/CB"]).map((k) => [k, 14]));
  const both = { uid: 1, attributes, positions: { dm: 20, dc: 20 } }, dm = { uid: 2, attributes, positions: { dm: 20, dc: 1 } }, cb = { uid: 3, attributes, positions: { dm: 1, dc: 20 } };
  assert.ok(ownScore(dm, spot)! < ownScore(both, spot)!);
  assert.equal(bestEleven([cb], [spot], ownScore)[0].player, null); // zonder DM-kennis hoort hij hier niet
});

test("retrain score: attributes only, for spots he does not know yet", () => {
  const attributes = Object.fromEntries([...Object.keys(WEIGHTS.CB), ...Object.keys(WEIGHTS.GK)].map((k) => [k, 14]));
  const [dc, gk] = toSpots(["DC", "GK"]);
  const back = { attributes, positions: { gk: 1, dr: 20, dc: 8 } };
  assert.deepEqual(retrainScore(back, dc), { score: groupScore(attributes, "CB"), familiarity: 8 });
  assert.equal(retrainScore({ attributes, positions: { gk: 1, dc: 15 } }, dc), null);
  assert.equal(retrainScore(back, gk), null);
  assert.equal(retrainScore({ attributes, positions: { gk: 20, dc: 1 } }, dc), null);
});
