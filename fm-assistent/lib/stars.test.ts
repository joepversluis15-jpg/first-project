import { test } from "node:test";
import assert from "node:assert/strict";
import { assignRows, estimate, starRows, type Pixels } from "./stars.ts";

const GOLD = [255, 180, 40], WHITE = [215, 210, 235], GREY = [95, 95, 105];

/** Tekent rijen sterren zoals FM: "g" goud, "w" wit, "." leeg, twee tekens per ster. Met zachte randen, dus ook tussen de pixels. */
function draw(strips: { x: number; y: number; pitch: number; halves: string }[], width = 260, height = 120, back = [20, 21, 28]): Pixels {
  const N = 5, data = new Float32Array(width * height * 4);
  const corners = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 1; return [r * Math.cos(a), r * Math.sin(a)]; });
  const inside = (x: number, y: number) => {
    let on = false;
    for (let i = 0, j = 9; i < 10; j = i++) {
      const [a, b] = corners[i], [c, d] = corners[j];
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on;
    }
    return on;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const near = strips.filter((s) => Math.abs(y - s.y) < s.pitch && x > s.x - s.pitch && x < s.x + 5 * s.pitch);
    if (!near.length) { data.set(back, (y * width + x) * 4); continue; }
    const sum = [0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const px = x + (i + 0.5) / N - 0.5, py = y + (j + 0.5) / N - 0.5;
      let c = back;
      for (const s of near) {
        const k = Math.min(4, Math.max(0, Math.round((px - s.x) / s.pitch))); // sterren overlappen niet
        const r = s.pitch * 0.49, u = (px - s.x - k * s.pitch) / r, v = (py - s.y) / r;
        if (!inside(u, v)) continue;
        const kind = s.halves[k * 2 + (u >= 0 ? 1 : 0)];
        c = kind === "g" ? GOLD : kind === "w" ? WHITE : inside(u * 1.45, v * 1.45) ? back : GREY;
      }
      for (let q = 0; q < 3; q++) sum[q] += c[q];
    }
    for (let q = 0; q < 3; q++) data[(y * width + x) * 4 + q] = sum[q] / (N * N);
  }
  return { data, width, height };
}

test("telt elke stand goed, ook als de sterren tussen de pixels vallen", () => {
  for (const pitch of [10.15, 12.75, 20]) for (const dx of [0, 0.3, 0.7]) for (let min = 2; min <= 10; min++) for (const extra of [0, 1, 2]) {
    if (min + extra > 10) continue;
    const halves = ("g".repeat(min) + "w".repeat(extra)).padEnd(10, ".");
    const rows = starRows(draw([{ x: 20 + dx, y: 30 + dx, pitch, halves }], 130, 60));
    assert.deepEqual(rows.map((r) => r.strips), [[{ min: min / 2, max: (min + extra) / 2 }]], `${halves} ${pitch} ${dx}`);
  }
});

test("twee kolommen naast elkaar, van links naar rechts", () => {
  const rows = starRows(draw([
    { x: 20, y: 30, pitch: 10.15, halves: "ggggg....." }, { x: 79, y: 30, pitch: 10.15, halves: "gggggggwww" },
    { x: 20.4, y: 53.4, pitch: 10.15, halves: "gggg......" }, { x: 79.4, y: 53.4, pitch: 10.15, halves: "gggggg...." },
  ]));
  assert.deepEqual(rows.map((r) => r.strips), [[{ min: 2.5, max: 2.5 }, { min: 3.5, max: 5 }], [{ min: 2, max: 2 }, { min: 3, max: 3 }]]);
});

test("een afgesneden kolom geeft niets in plaats van een gok", () => {
  const img = draw([{ x: 90, y: 30, pitch: 10.15, halves: "gggggggg.." }], 120, 60);
  assert.deepEqual(starRows(img), []);
});

test("wit telt half mee in de schatting", () => {
  assert.equal(estimate({ min: 3, max: 3 }), 3);
  assert.equal(estimate({ min: 3.5, max: 5 }), 4);
  assert.equal(estimate({ min: 3.5, max: 4 }), 3.5);
});

const s = { min: 3, max: 3 }, row = (y: number, n = 2) => ({ y, strips: Array(n).fill(s) });

test("elke speler krijgt zijn eigen regel", () => {
  const rows = [row(0.2), row(0.3), row(0.4)];
  assert.deepEqual(assignRows([0.21, 0.33, 0.44], rows), rows);
  assert.deepEqual(assignRows([0.2, 0.4], rows), [rows[0], rows[2]]);
  assert.deepEqual(assignRows([0.2, 0.3, 0.4, 0.5], rows), [...rows, null]);
  assert.deepEqual(assignRows([0.29, 0.31], rows), [null, null]);
  assert.deepEqual(assignRows([null, 0.3], rows), [null, rows[1]]);
});

test("profiel: de regel met twee keer sterren, niet die van een rol", () => {
  assert.deepEqual(assignRows([0.05], [row(0.15), row(0.5, 1)]), [row(0.15)]);
  assert.deepEqual(assignRows([0.05], [row(0.5, 1)]), [null]);
});
