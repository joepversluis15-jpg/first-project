import { test } from "node:test";
import assert from "node:assert/strict";
import { blend, ceilingCa, declineAge, futureScore, growthOf, projectCa, scoutFuture, stuck } from "./potential.ts";

test("growth follows age and never passes PA", () => {
  assert.equal(projectCa(100, 180, 17), 128); // 13 + 7,4 + 7,4
  assert.equal(projectCa(140, 145, 20), 145);
  assert.equal(projectCa(130, 170, 30), 130);
  assert.equal(projectCa(150, 140, 20), 150); // PA onder CA: niet achteruit
});

test("a young talent gains, a player at his ceiling does not, a veteran declines", () => {
  assert.ok(futureScore(13, 110, 160, 18) > 14);
  assert.equal(futureScore(15, 145, 145, 23), 15);
  assert.ok(futureScore(15, 145, 145, 32) < 15);
  assert.ok(futureScore(15, 145, 145, 29) < 15 && futureScore(15, 145, 145, 29) > futureScore(15, 145, 145, 33));
});

const scout = (currentAge: number | null, ca_stars: number | null, pa_stars: number | null, ability: { ca: number; pa: number } | null = null) => ({ currentAge, ca_stars, pa_stars, ability });

test("a scouted player is projected with his real CA and PA, whatever the stars say", () => {
  assert.equal(scoutFuture(13, scout(20, 3, 5, { ca: 140, pa: 142 })), futureScore(13, 140, 142, 20));
  assert.equal(scoutFuture(13, scout(20, null, null, { ca: 120, pa: 160 })), futureScore(13, 120, 160, 20));
  assert.equal(scoutFuture(13, scout(null, 3, 5, { ca: 120, pa: 160 })), null);
});

test("without CA and PA the stars decide, and without stars it stays unknown", () => {
  assert.ok(scoutFuture(13, scout(19, 3, 4.5))! > 13);
  assert.equal(scoutFuture(13, scout(19, 3, null)), null);
  assert.equal(scoutFuture(13, scout(22, 4, 4)), 13);
});

test("focus decides how much the future counts", () => {
  assert.equal(blend(14, 16, "nu"), 14);
  assert.ok(blend(14, 16, "balans") < blend(14, 16, "toekomst"));
  assert.equal(blend(14, null, "toekomst"), 14);
});

test("the hidden ceiling caps growth, but never takes CA away", () => {
  assert.equal(ceilingCa(160, 3), 136);
  assert.equal(ceilingCa(160, 0), 160);
  assert.equal(ceilingCa(160, null), 160);
  assert.equal(projectCa(130, 160, 18, 3), 136);
  assert.equal(projectCa(140, 160, 18, 3), 140);
  assert.ok(futureScore(13, 130, 160, 18, { tier: 3 }) < futureScore(13, 130, 160, 18));
  assert.equal(stuck(135, 160, 3), true);
  assert.equal(stuck(120, 160, 3), false);
  assert.equal(stuck(160, 160, 5), false); // gewoon volgroeid
  assert.equal(stuck(158, 160, 3), false); // boven het plafond en bijna op PA: niets te winnen
});

test("character decides when the body declines", () => {
  const c = { professionalism: 12, ambition: 12, determination: 12, injury_proneness: 5, strength: 12 };
  assert.equal(declineAge(c), 31);
  assert.equal(declineAge({ ...c, professionalism: 16 }), 32);
  assert.equal(declineAge({ ...c, ambition: 4 }), 29);
  assert.equal(declineAge({ ...c, injury_proneness: 15 }), 30);
  assert.equal(declineAge({ ...c, strength: 18 }), 32);
  assert.equal(declineAge(c, true), 32);
  assert.equal(declineAge(null), 31);
  assert.ok(futureScore(15, 145, 145, 30, { declineFrom: 32 }) > futureScore(15, 145, 145, 30, { declineFrom: 30 }));
});

test("growth in plain words", () => {
  const p = { ca: 159, pa: 168, age: 22, tier: 4, loan: false };
  const at = (x: Partial<typeof p>) => growthOf({ ...p, ...x })!;
  assert.deepEqual([at({}).state, at({}).tag, at({}).contract, at({}).ceiling], ["vast", "zit vast", true, 159]);
  assert.match(at({}).text, /nieuw contract/);
  // Een huurling kun je geen contract geven, en op je dertigste helpt het niet meer.
  assert.equal(at({ loan: true }).contract, false);
  assert.doesNotMatch(at({ loan: true }).text, /nieuw contract/);
  assert.deepEqual([at({ age: 30 }).state, at({ age: 30 }).contract], ["nauwelijks", false]);
  assert.equal(at({ ca: 167, tier: 5 }).state, "klaar");
  assert.deepEqual([at({ ca: 110, pa: 164, tier: 4 }).state, at({ ca: 110, pa: 164, tier: 4 }).tag], ["groeit", "+14"]);
  assert.equal(at({ ca: 141, pa: 145, tier: 4 }).tag, "bijna max");
  assert.match(at({ ca: 110, pa: 164, tier: 4 }).text, /stopt hij bij 155/);
  assert.equal(growthOf({ ...p, pa: null }), null);
});
