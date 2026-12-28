import assert from "node:assert/strict";
import { test } from "node:test";
import { bestBench, playingTime, promisedTime, wants } from "./bench.ts";
import { WEIGHTS, toSpots, type XiSlot } from "./scoring.ts";

const keys = [...new Set(Object.values(WEIGHTS).flatMap((w) => Object.keys(w)))];
const man = (uid: number, level: number, positions: Record<string, number>) => ({ uid, attributes: Object.fromEntries(keys.map((k) => [k, level])), positions, condition: 10000, sharpness: 10000 });
type Man = ReturnType<typeof man>;
const spots = toSpots(["GK", "DC", "DC", "MC", "MC", "ST"]);
const pos = [{ gk: 20 }, { dc: 20 }, { dc: 20 }, { mc: 20 }, { mc: 20 }, { st: 20 }].map((p) => ("st" in p ? { st: 20, stc: 20 } : p)) as Record<string, number>[];
const xi = spots.map((s, i): XiSlot<Man> => ({ slot: s.slot, group: s.group, player: man(i + 1, 15, pos[i]), score: 15, value: 0 }));
const pool = [man(10, 12, pos[0]), man(11, 13, pos[0]), man(20, 14, pos[1]), man(21, 11, pos[1]), man(30, 14, pos[3]), man(31, 13, pos[3]), man(32, 12, pos[3]), man(33, 11, pos[3]), man(40, 14, pos[5]), man(41, 13, pos[5]), man(42, 12, pos[5]), man(43, 5, pos[5])];
const run = (need: (p: Man) => number = () => 0) => bestBench(xi, spots, pool, need);
const uids = (r: ReturnType<typeof run>) => r.places.map((p) => p.player.uid);

test("negen man, één keeper, en de beste vervanger van elke plek", () => {
  const r = run();
  assert.equal(r.places.length, 9);
  assert.deepEqual(uids(r).filter((u) => u < 20), [11]);
  for (const u of [20, 30, 40]) assert.ok(uids(r).includes(u));
  assert.ok(!uids(r).includes(43));
  assert.deepEqual(r.open, []);
});

test("wie minuten nodig heeft krijgt een vrije plek, maar verdringt nooit de beste vervanger", () => {
  assert.ok(uids(run((p) => (p.uid === 41 ? 5 : 0))).includes(41));
  // Veel te zwak: ook met een belofte niet, zolang er betere keuzes zijn.
  assert.ok(!uids(run((p) => (p.uid === 43 ? 5 : 0))).includes(43));
  const r = run((p) => (p.uid === 21 ? 5 : 0));
  assert.ok(uids(r).includes(20) && uids(r).includes(21));
});

test("een plek die niemand kan spelen wordt gemeld", () => {
  const r = bestBench(xi, spots, pool.filter((p) => !p.positions.dc && !p.positions.gk), () => 0);
  assert.deepEqual(r.open, [0, 1, 2]);
  assert.deepEqual(bestBench(xi, spots, [], () => 0).places, []);
});

test("een wissel staat maar één keer in de lijst", () => {
  const { changes } = run();
  assert.ok(changes.length <= 5);
  assert.equal(new Set(changes.map((c) => c.index)).size, changes.length);
  assert.equal(new Set(changes.map((c) => c.player.uid)).size, changes.length);
});

test("speeltijd: achter op de afspraak, niet bij huurlingen, en een belofte telt extra", () => {
  const star = { squad_status: "STAR_PLAYER", on_loan: false };
  assert.equal(playingTime(star, 25, 100).behind, 0.5);
  assert.equal(playingTime(star, 90, 100).behind, 0);
  assert.equal(playingTime({ ...star, on_loan: true }, 25, 100).behind, 0);
  assert.equal(playingTime(star, 0, 0).behind, 0);
  assert.equal(wants(playingTime(star, 90, 100, true), { age: 25, on_loan: false }, 0), 0.5);
  assert.equal(wants(playingTime(star, 90, 100), { age: 18, on_loan: false }, 1.6), 0.2);
  const p = promisedTime([{ uid: 1, kind: "PLAYING_TIME", due: "2030-05-01" }, { uid: 2, kind: "25", due: null }, { uid: 3, kind: "PLAYING_TIME", due: "2030-01-01" }], "2030-03-28");
  assert.deepEqual([...p.keys()], [1]);
});

test("een lege plek in het elftal geeft geen wissel voor niemand", () => {
  const holes = xi.map((x, i) => (i === 3 || i === 5 ? { ...x, player: null, score: null } : x)) as XiSlot<Man>[];
  const { changes, places } = bestBench(holes, spots, [...pool, man(34, 16, pos[3])], () => 0);
  assert.ok(places.length > 0 && changes.length > 0);
  assert.ok(changes.every((c) => holes[c.index].player));
});
