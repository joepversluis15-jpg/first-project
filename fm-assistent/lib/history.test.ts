import { test } from "node:test";
import assert from "node:assert/strict";
import { bestShownGroup, buildTimeline, shownAttributes, shownGroups, showValue, type HistoryRow } from "./history.ts";

const outfield = (pace: number) => ({
  pace, acceleration: 14, stamina: 13, strength: 12, anticipation: 12, jumping_reach: 11, dribbling: 12,
  finishing: 10, work_rate: 13, concentration: 12, balance: 12, agility: 11, reflexes: 3, aerial_reach: 2,
});

const row = (date: string, attributes: HistoryRow["attributes"], source: HistoryRow["source"] = "save"): HistoryRow => ({
  source, in_game_date: date, name: "Test", club_name: "Club", age: 21, ca: null, pa: null, attributes,
});

test("tijdlijn sorteert op datum en rekent verschillen uit", () => {
  const t = buildTimeline([row("2028-01-01", outfield(15)), row("2027-07-01", outfield(13))]);
  assert.deepEqual(t.map((s) => s.in_game_date), ["2027-07-01", "2028-01-01"]);
  assert.deepEqual(t[0].deltas, {});
  assert.deepEqual(t[1].deltas, { pace: 2 });
  assert.ok((t[1].scoreDeltas.FB ?? 0) > 0, "hogere Pace geeft een hogere back-score");
});

test("bereik uit scouting: geen attribuut- of scoreverschil, wel een score", () => {
  const scout = Object.fromEntries(Object.entries(outfield(15)).map(([k, v]) => [k, { min: v - 1, max: v + 1 }]));
  const t = buildTimeline([row("2027-07-01", outfield(13)), row("2028-01-01", scout, "scout")]);
  assert.deepEqual(t[1].deltas, {});
  assert.deepEqual(t[1].scoreDeltas, {});
  const fb = t[1].scores.FB!;
  assert.ok(fb.low < fb.mid && fb.mid < fb.high);
});

test("exacte waarde uit scouting (min = max) telt wel mee", () => {
  const t = buildTimeline([row("2027-07-01", outfield(13)), row("2028-01-01", { pace: { min: 14, max: 14 } }, "scout")]);
  assert.deepEqual(t[1].deltas, { pace: 1 });
});

test("veldspeler: geen keepergroep en geen keeperattributen", () => {
  const t = buildTimeline([row("2027-07-01", outfield(13))]);
  assert.ok(!shownGroups(t).includes("GK"));
  assert.ok(shownGroups(t).includes("ST"));
  const attrs = shownAttributes(t, false);
  assert.ok(attrs.includes("pace") && !attrs.includes("reflexes"));
  assert.ok(attrs.indexOf("dribbling") < attrs.indexOf("pace"), "FM-volgorde: technisch voor fysiek");
});

test("keeper: alleen de keepergroep", () => {
  const gk = { agility: 16, reflexes: 16, aerial_reach: 15, concentration: 14, handling: 14, pace: 8, acceleration: 8 };
  assert.deepEqual(shownGroups(buildTimeline([row("2027-07-01", gk)])), ["GK"]);
});

test("beste positie alleen binnen zijn eigen posities", () => {
  const t = buildTimeline([row("2027-07-01", outfield(13))]);
  const groups = shownGroups(t, ["DC"]);
  assert.equal(bestShownGroup(t, groups, ["DC"]), "CB");
  assert.equal(bestShownGroup(t, groups, ["DM", "MC"]) === "DM" || bestShownGroup(t, groups, ["DM", "MC"]) === "CM", true);
  assert.notEqual(bestShownGroup(t, groups, []), null, "zonder posities: hoogste score");
});

test("keeper herkend aan zijn positie", () => {
  const t = buildTimeline([row("2027-07-01", outfield(13))]);
  assert.deepEqual(shownGroups(t, ["GK"]), ["GK"]);
});

test("waarden tonen", () => {
  assert.equal(showValue(12), "12");
  assert.equal(showValue({ min: 12, max: 14 }), "12–14");
  assert.equal(showValue({ min: 12, max: 12 }), "12");
  assert.equal(showValue(undefined), "–");
});
