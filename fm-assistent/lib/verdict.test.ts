import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanMoney, parseMoney, verdict } from "./verdict.ts";

const mine = { now: 14, future: 14.5 };

test("verdict against your starter", () => {
  assert.equal(verdict({ now: 15.5, future: 15.5 }, mine, 13, "balans").label, "Grote versterking");
  assert.equal(verdict({ now: 14.5, future: 15 }, mine, 13, "balans").label, "Versterking");
  assert.equal(verdict({ now: 14.1, future: 14.4 }, mine, 13, "balans").label, "Zelfde niveau");
  assert.equal(verdict({ now: 13.5, future: 13.5 }, mine, 13, "balans").label, "Betere reserve");
  assert.equal(verdict({ now: 12, future: 12.5 }, mine, 13, "balans").label, "Geen verbetering");
  assert.equal(verdict({ now: 12, future: null }, null, null, "balans").label, "Vult een gat");
});

test("a talent counts when you look ahead, not when you only care about now", () => {
  const kid = { now: 12.8, future: 15.2 };
  assert.equal(verdict(kid, mine, 13, "balans").label, "Talent voor later");
  assert.equal(verdict(kid, mine, 13, "nu").label, "Geen verbetering");
});

test("unknown potential compares only the present", () => {
  assert.equal(verdict({ now: 14.5, future: null }, { now: 14, future: 17 }, 13, "toekomst").label, "Versterking");
});

test("money from FM screens", () => {
  assert.equal(cleanMoney("\u001610.5M - \u001613M"), "£10.5M - £13M");
  assert.equal(cleanMoney("#5M - #7M"), "£5M - £7M");
  assert.equal(parseMoney("£12.5M - £15.5M"), 15_500_000);
  assert.equal(parseMoney("£950K"), 950_000);
  assert.equal(parseMoney("€2.9M"), 2_494_000);
  assert.equal(parseMoney("£12,500 p/w"), 12_500);
  assert.equal(parseMoney("Unknown"), null);
  assert.equal(parseMoney("£0"), 0);
});
