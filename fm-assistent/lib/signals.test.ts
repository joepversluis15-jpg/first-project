import { test } from "node:test";
import assert from "node:assert/strict";
import { signals, type SignalPlayer, type SignalSpot } from "./signals.ts";

const player = (uid: number, now: number, o: Partial<SignalPlayer> & { future?: number; at?: number[] } = {}): SignalPlayer => ({
  uid, name: `P${uid}`, age: 25, kind: "eerste", onLoan: false, loanEnd: null, contractEnd: "2033-06-30", minutes: 500,
  spots: new Map((o.at ?? [1]).map((n) => [n, { now, future: o.future ?? now }])), ...o,
});
const spot = (o: Partial<SignalSpot> = {}): SignalSpot =>
  ({ n: 1, label: "BPD", code: "BPD", p25: 13, median: 14, starter: 1, starterScore: 15, ...o });
const run = (players: SignalPlayer[], spots = [spot()], wage: { budget: number; payroll: number } | null = null) =>
  signals({ today: "2029-09-28", players, spots, wage }).map((s) => s.title);

test("a squad in order gives no signals", () => {
  assert.deepEqual(run([player(1, 15), player(2, 13.5)]), []);
});

test("missing or weak reserve", () => {
  assert.deepEqual(run([player(1, 15)]), ["Geen goede reserve voor BPD"]);
  assert.deepEqual(run([player(1, 15), player(2, 11)]), ["Geen goede reserve voor BPD"]);
});

test("one reserve cannot cover two spots", () => {
  const spots = [spot(), spot({ n: 2, label: "DM", code: "DM", starter: 3 })];
  const both = player(2, 14, { at: [1, 2] });
  assert.deepEqual(run([player(1, 15), player(3, 15, { at: [2] }), both], spots), ["Geen goede reserve voor DM"]);
});

test("loan starters and expiring contracts, but not for players who do not matter", () => {
  assert.deepEqual(run([player(1, 15, { onLoan: true, loanEnd: "2030-05-31" }), player(2, 14)]), ["P1 is gehuurd"]);
  assert.deepEqual(run([player(1, 15, { contractEnd: "2030-06-30" }), player(2, 14)]), ["Contract van P1 loopt af"]);
  assert.deepEqual(run([player(1, 15), player(2, 14, { contractEnd: "2030-06-30" })]), []);
});

test("loaned-out player better than the starter, and talents without minutes", () => {
  assert.deepEqual(run([player(1, 15), player(2, 14), player(3, 16, { kind: "verhuurd" })]), ["P3 is verhuurd maar beter"]);
  assert.deepEqual(run([player(1, 15), player(2, 13, { age: 19, minutes: 20, future: 15 })]), ["Geef P2 minuten"]);
});

test("wages over budget", () => {
  assert.deepEqual(run([player(1, 15), player(2, 14)], [spot()], { budget: 100, payroll: 103 }), ["Je zit boven je salarisbudget"]);
});

test("ceiling and sharpness only for players who matter", () => {
  assert.deepEqual(run([player(1, 15), player(2, 14, { age: 20, stuck: true })]), ["P2 zit aan zijn groeiplafond"]);
  assert.deepEqual(run([player(1, 15), player(2, 14), player(3, 9, { age: 20, stuck: true })]), []);
  assert.deepEqual(run([player(1, 15, { sharpness: 70 }), player(2, 14, { sharpness: 40 })]), ["P1 mist wedstrijdritme"]);
});
