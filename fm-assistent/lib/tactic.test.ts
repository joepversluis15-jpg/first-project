import { test } from "node:test";
import assert from "node:assert/strict";
import { activeTactic, distinctRoles, phasesOf, plekken, positionNames, type RawSlot, type RawTactic, phaseGap } from "./tactic.ts";

const s = (n: number, ip: string, ip_side: string, ip_role: string | null, oop = ip, oop_side = ip_side): RawSlot =>
  ({ n, ip, ip_side, ip_role, oop, oop_side, oop_role: null });

const trsh: RawTactic = {
  index: 0, name: "TRSH 3133 CWDWB", mentality: "ATTACKING", slots: [
    s(0, "GK", "C", "Ball-Playing Goalkeeper"), s(1, "DC", "L", null), s(2, "DC", "C", "Ball-Playing Centre-Back"), s(3, "DC", "R", null),
    s(4, "DM", "C", "Defensive Midfielder"), s(5, "ML", "L", null, "WBL"), s(6, "MC", "C", null, "DM", "L"), s(7, "MR", "R", null, "WBR"),
    s(8, "ST", "L", "Centre Forward", "AML"), s(9, "ST", "C", "Centre Forward", "AMC", "C"), s(10, "ST", "R", "Channel Forward", "AMR"),
  ],
};
const back4: RawTactic = {
  index: 1, name: "Vier achter", mentality: null, slots: [
    s(0, "GK", "C", null), s(1, "DR", "R", null), s(2, "DC", "R", null), s(3, "DC", "L", null), s(4, "DL", "L", null),
  ],
};

test("missing roles come from the published tactic and are marked as such", () => {
  const p = plekken(trsh);
  assert.deepEqual(p.map((x) => x.code), ["BPGK", "OCB", "BCB", "OCB", "DM", "W", "CHM", "W", "CFD", "CFD", "CHF"]);
  assert.equal(p[1].roleSource, "gepubliceerd");
  assert.equal(p[2].roleSource, "save");
  assert.equal(p[1].label, "OCB links");
  assert.equal(p[2].label, "BCB");
});

test("a wide midfielder who defends as wing-back is judged as wing-back", () => {
  const p = plekken(trsh);
  assert.equal(p[5].slot, "MWBL");
  assert.equal(p[5].group, "FB");
  assert.equal(p[7].slot, "MWBR");
});

test("your own choice wins over everything", () => {
  const p = plekken(trsh, { 3: "Ball-Playing Centre-Back" });
  assert.equal(p[3].code, "BCB");
  assert.equal(p[3].roleSource, "zelf");
});

test("unknown role falls back to the position", () => {
  const p = plekken(back4);
  assert.equal(p[1].role, null);
  assert.equal(p[1].roleSource, "onbekend");
  assert.deepEqual(p.map((x) => x.label), ["GK", "DR", "DC rechts", "DC links", "DL"]);
});

test("the active tactic is the one that fits the selected players", () => {
  const selection = [{ slot: 1, uid: 1, sub: false }, { slot: 4, uid: 4, sub: false }, { slot: 1, uid: 9, sub: true }];
  const rb = new Map<number, Record<string, number>>([[1, { dr: 20, dc: 5 }], [4, { dl: 20, dm: 1 }]]);
  const cb = new Map<number, Record<string, number>>([[1, { dr: 5, dc: 20 }], [4, { dl: 1, dm: 20 }]]);
  assert.equal(activeTactic([trsh, back4], selection, rb)!.name, "Vier achter");
  assert.equal(activeTactic([trsh, back4], selection, cb)!.name, "TRSH 3133 CWDWB");
  assert.equal(activeTactic([], selection, cb), null);
});

test("same role is listed once", () => {
  assert.deepEqual(distinctRoles(plekken(trsh)).map((r) => [r.label, r.plekken.length]),
    [["BPGK", 1], ["OCB", 2], ["BCB", 1], ["DM", 1], ["W links", 1], ["CHM", 1], ["W rechts", 1], ["CFD", 2], ["CHF", 1]]);
});

test("phase gap names the phase he does not know", () => {
  assert.equal(phaseGap({ mr: 8, wbr: 18 }, { ip: "MR", oop: "WBR" }), "met bal MR 8");
  assert.equal(phaseGap({ mr: 18, wbr: 18 }, { ip: "MR", oop: "WBR" }), null);
});

const lxs = (name: string, middle: string): RawTactic => ({
  index: 0, name, mentality: "ATTACKING", slots: [
    s(0, "GK", "C", null), s(1, "DC", "R", "Ball-Playing Centre-Back"), s(2, "MR", "R", null, "WBR"), s(3, "MC", "L", null, "DM"),
    s(4, "ST", "C", "Centre Forward", "AMC"), { ...s(5, "DM", "C", "Defensive Midfielder", "DC"), oop_role: middle }, s(6, "MC", "R", null, "DM"),
    s(7, "ST", "L", "Centre Forward", "AML"), s(8, "DC", "L", "Ball-Playing Centre-Back"), s(9, "ST", "R", "Centre Forward", "AMR"), s(10, "ML", "L", null, "WBL"),
  ],
});

test("LXS 2143: roles as on the tactics screen, and the DM is judged on both his positions", () => {
  const p = plekken(lxs("LXS 2143 v29.61 WB WOW", "Centre-Back"));
  assert.deepEqual(p.map((x) => x.code), ["GK", "BCB", "W", "AM", "CFD", "DM", "AM", "CFD", "BCB", "CFD", "W"]);
  assert.ok(p.every((x) => x.role));
  assert.deepEqual([p[5].slot, p[5].group, p[5].oopRole], ["DMCB", "DM/CB", "Centre-Back"]);
  assert.equal(plekken(trsh)[4].slot, "DM");
});

test("two versions with the same positions: your own choice decides", () => {
  const both = [lxs("LXS 2143 v29 WB WOW", "Covering Centre-Back"), lxs("LXS 2143 v29.61 WB WOW", "Centre-Back"), trsh];
  const selection = [{ slot: 5, uid: 1, sub: false }, { slot: 8, uid: 2, sub: false }];
  const positions = new Map<number, Record<string, number>>([[1, { dm: 20 }], [2, { dc: 20 }]]);
  assert.equal(activeTactic(both, selection, positions, "LXS 2143 v29.61 WB WOW")!.name, "LXS 2143 v29.61 WB WOW");
  assert.equal(activeTactic(both, selection, positions, "TRSH 3133 CWDWB")!.name, "LXS 2143 v29 WB WOW");
});

test("a spot is judged on its position in each phase", () => {
  const of = (ip: string, oop: string, role: string | null) => phasesOf({ ip, oop, role }).map((p) => [p.code, p.group, p.role]);
  assert.deepEqual(of("DM", "DC", "Defensive Midfielder"), [["DM", "DM", "Defensive Midfielder"], ["DC", "CB", null]]);
  assert.deepEqual(of("ML", "WBL", "Winger"), [["ML", "W", "Winger"], ["WBL", "FB", null]]);
  assert.deepEqual(of("ST", "AMC", "Centre Forward"), [["ST", "ST", "Centre Forward"], ["AMC", "AMC", null]]);
});

test("rollen krijgen de naam van hun positie, van achter naar voren", () => {
  assert.deepEqual([...positionNames(distinctRoles(plekken(trsh))).values()], ["GK", "CB OCB", "CB BCB", "LWB", "RWB", "DM", "CM", "ST CFD", "ST CHF"]);
  assert.deepEqual([...positionNames(distinctRoles(plekken(back4))).values()], ["GK", "CB", "LB", "RB"]);
});
