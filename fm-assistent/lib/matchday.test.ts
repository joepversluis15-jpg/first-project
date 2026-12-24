import assert from "node:assert/strict";
import { test } from "node:test";
import { absentees, changes, crossed, speedLost, todayScore, upcoming, type Matchday } from "./matchday.ts";
import { WEIGHTS, ownScore, toSpots, type XiSlot } from "./scoring.ts";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is geen ${b}`);
const attributes: Record<string, number> = Object.fromEntries(Object.values(WEIGHTS).flatMap((w) => Object.keys(w)).map((k) => [k, 14]));
const st = toSpots(["ST"])[0];
const man = (uid: number, condition: number | null, sharpness: number | null) => ({ uid, attributes, positions: { st: 20 }, condition, sharpness });

test("de aftrek volgt de meetpunten en telt conditie en ritme op", () => {
  near(speedLost({ condition: 10000, sharpness: 10000 }), 0);
  near(speedLost({ condition: 9000, sharpness: null }), 0.8);
  near(speedLost({ condition: 7000, sharpness: null }), 2.7);
  near(speedLost({ condition: 9500, sharpness: 8000 }), 0.4 + 1.3);
  near(speedLost({ condition: null, sharpness: 5000 }), 2.8 + 0.75);
});

test("fit is gewoon zijn score, vermoeid minder, en de speler zelf verandert niet", () => {
  assert.equal(todayScore(man(1, 10000, 10000), st), ownScore(man(1, 0, 0), st));
  assert.ok(todayScore(man(1, 8000, 10000), st)! < ownScore(man(1, 0, 0), st)!);
  assert.equal(attributes.pace, 14);
});

const m: Matchday = {
  fixtures: [{ date: "2030-01-19", competition_id: 7, home: false, opponent: "B" }, { date: "2030-01-16", competition_id: 662, home: false, opponent: "A" }, { date: "2030-01-12", competition_id: 661, home: false, opponent: "Z" }],
  injuries: [{ uid: 1, back: "2030-01-10", type: "x" }, { uid: 2, back: "2030-02-01", type: null }],
  bans: [{ uid: 3, scope: "competition", competition_id: 7 }, { uid: 4, scope: "competition", competition_id: 662 }, { uid: 5, scope: "nation", competition_id: null }],
};

test("alleen een lopende blessure en een schorsing in deze competitie houden iemand eruit", () => {
  const [next] = upcoming(m, "2030-01-16");
  assert.equal(next.opponent, "A");
  const out = absentees(m, next, "2030-01-16");
  assert.deepEqual(out.filter((x) => x.certain).map((x) => x.uid).sort(), [2, 4]);
  assert.deepEqual(out.filter((x) => !x.certain).map((x) => x.uid), [5]);
  assert.deepEqual(absentees(null, null, "2030-01-16"), []);
});

test("wissels: erin, eruit en verschuiven", () => {
  const xi = (...uids: number[]) => uids.map((uid) => ({ ...st, player: man(uid, null, null), score: 1, value: 1 }) as XiSlot<ReturnType<typeof man>>);
  const c = changes(xi(1, 2, 3), xi(2, 1, 4));
  assert.deepEqual([c.ins.map((x) => x.player.uid), c.outs.map((x) => x.player.uid), c.moves.map((x) => x.player.uid)], [[4], [3], [2, 1]]);
});

test("een DM die zonder bal niet in het midden zakt of een flank die oversteekt valt op", () => {
  const s = (slot: "DMCB" | "MWBL" | "ST", ipSide: string, oopSide: string) => ({ ...toSpots([slot])[0], ip: "", oop: "", ipSide, oopSide, label: slot });
  assert.equal(crossed([s("DMCB", "C", "C"), s("MWBL", "L", "L"), s("ST", "C", "L")]).length, 0);
  assert.equal(crossed([s("DMCB", "C", "L"), s("ST", "L", "R")]).length, 2);
});
