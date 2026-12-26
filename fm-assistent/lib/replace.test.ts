import { test } from "node:test";
import assert from "node:assert/strict";
import { endsSoon, shortfall, why } from "./replace.ts";

test("shortfall is measured against the top quarter, now and later, weighted by focus", () => {
  const s = shortfall(15, 14, 16, 2, "balans");
  assert.equal(s.nu, 2);
  assert.equal(s.later, 4);
  assert.ok(Math.abs(s.samen - 2.7) < 1e-9);
  assert.deepEqual(shortfall(17, 16, 16, 2, "balans"), { nu: 0, later: 0, samen: 0 });
  assert.equal(shortfall(null, 16, 16, 1, "nu").samen, 15);
});

const base = { today: "2030-03-28", now: 15, later: 15, pct: 60, loanUntil: null, onLoan: false, contractEnd: "2034-06-30", leaves: false };
test("the reason names the most urgent thing first", () => {
  assert.deepEqual(why(base), { text: "beter dan 60%", tone: "goed" });
  assert.deepEqual(why({ ...base, pct: 39 }), { text: "zwakker dan 61%", tone: "let" });
  assert.equal(why({ ...base, pct: 10 }).tone, "slecht");
  assert.deepEqual(why({ ...base, onLoan: true, loanUntil: "2030-06-30" }), { text: "huurling tot jun 2030", tone: "slecht" });
  assert.deepEqual(why({ ...base, later: 14.6 }), { text: "beter dan 60%, wordt minder", tone: "let" });
  assert.equal(why({ ...base, now: null }).tone, "slecht");
});

test("a contract is urgent in its last year", () => {
  assert.ok(endsSoon("2030-06-30", "2030-03-28"));
  assert.ok(!endsSoon("2032-06-30", "2030-03-28"));
  assert.ok(!endsSoon(null, "2030-03-28"));
});
