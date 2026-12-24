import assert from "node:assert/strict";
import { test } from "node:test";
import { BENCH, benchSummary, lines, seasonStart, shapeOfMatch, summarize, type Appearance, type Match } from "./tactic-check.ts";

const LXS = "DC DC DM GK MC MC ML MR ST ST ST", TRSH = "DC DC DC DM GK MC ML MR ST ST ST";
const man = (code: string, over: Partial<Appearance> = {}): Appearance => ({ uid: 1, name: "A", code, min: 90, sub: false, g: 0, a: 0, r: 7, ...over });
const match = (codes: string, over: Partial<Match> = {}): Match => ({
  date: "2030-01-01", opponent: "B", home: true, competition_id: 7, goals_for: 2, goals_against: 1, xg_for: 2.5, xg_against: 1,
  shots_for: 20, shots_against: 8, possession: 40, lineup: codes.split(" ").map((c) => man(c)), ...over,
});

test("de opstelling verraadt de tactiek, ook als er één speler ontbreekt", () => {
  const both = [LXS, LXS, TRSH];
  assert.equal(shapeOfMatch(match(LXS), both), LXS);
  assert.equal(shapeOfMatch(match(TRSH), both), TRSH);
  assert.equal(shapeOfMatch(match(LXS.replace("DC ", "")), both), LXS);
});

test("onduidelijk of onvolledig is geen gok", () => {
  const both = [LXS, TRSH];
  assert.equal(shapeOfMatch(match(LXS.replace("MC ", "")), both), null); // past bij allebei
  assert.equal(shapeOfMatch(match("GK DC DC DM"), both), null);
  assert.equal(shapeOfMatch(match("AMC DC DC DM GK MC ML MR ST ST ST"), both), null);
  assert.equal(shapeOfMatch(match(LXS, { lineup: null }), both), null);
});

test("invallers tellen niet voor de vorm", () => {
  const m = match(LXS);
  m.lineup!.push(man("DC", { sub: true }));
  assert.equal(shapeOfMatch(m, [LXS, TRSH]), LXS);
});

test("gemiddelden per wedstrijd, zonder wedstrijden waarvan cijfers ontbreken", () => {
  const s = summarize([match(LXS), match(LXS, { goals_for: 1 }), match(LXS, { xg_for: null })])!;
  assert.deepEqual([s.n, s.points, s.gf, s.xgf], [2, 2, 1.5, 2.5]);
  assert.equal(summarize([]), null);
});

test("de test: posities samen maken ongeveer het totaal aan goals", () => {
  for (const [name, b] of Object.entries(BENCH)) {
    const goals = Object.values(b.lines).reduce((s, l) => s + l.goals, 0);
    assert.ok(Math.abs(goals - b.gf) <= 4, `${name}: ${goals} tegenover ${b.gf}`);
    assert.ok(benchSummary(b).points > 2);
  }
});

test("een linie valt pas op als het verschil meer is dan toeval", () => {
  const bench = BENCH["LXS 2143 v29.61 WB WOW"];
  const play = (g: number, r: number) => Array.from({ length: 10 }, () => match(LXS, { lineup: [man("ST", { g }), man("DC", { r })] }));
  const at = (ms: Match[], code: string) => lines(ms, bench).find((l) => l.code === code)!;
  assert.equal(at(play(4, 7), "ST").verdict, "volgens"); // 40 tegenover 40,5 verwacht
  assert.equal(at(play(1, 7), "ST").verdict, "onder");
  assert.equal(at(play(4, 6.5), "DC").verdict, "onder");
  assert.equal(at(play(4, 7).slice(0, 4), "ST").verdict, "weinig");
  assert.equal(at(play(4, 7), "ST").players[0].min, 900);
});

test("het seizoen begint op 1 juli", () => {
  assert.equal(seasonStart("2030-01-16"), "2029-07-01");
  assert.equal(seasonStart("2030-08-01"), "2030-07-01");
});
