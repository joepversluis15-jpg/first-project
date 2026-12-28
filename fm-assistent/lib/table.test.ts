import { test } from "node:test";
import assert from "node:assert/strict";
import { GLYPHS, GLYPH_H, GLYPH_W } from "./glyphs.ts";
import type { Pixels } from "./stars.ts";
import { assignTable, headingKey, readTable, type Table } from "./table.ts";

/** Tekent getallen met de eigen cijfervormen, op een donkere achtergrond, met de tekens zo dicht op elkaar als FM ze zet. */
function draw(cells: { x: number; y: number; text: string }[], width = 900, height = 260, color = [255, 220, 40]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(20);
  for (const { x, y, text } of cells) {
    const shapes = [...text].map((c) => {
      if (c === "-") return { w: 5, on: (i: number, j: number) => i > 0 && i < 4 && (j === 7 || j === 8) ? 1 : 0 };
      if (c === "~") return { w: 5, on: (i: number, j: number) => i > 0 && (j === 7 || j === 8) ? 1 : 0 }; // streepje dat het volgende cijfer raakt
      const p = GLYPHS.find(([k]) => k === c)![1][0], lo = Math.min(...p), hi = Math.max(...p);
      const used = Array.from({ length: GLYPH_W }, (_, i) => i).filter((i) => Array.from({ length: GLYPH_H }, (_, j) => (p[j * GLYPH_W + i] - lo) / (hi - lo)).some((v) => v > 0.3));
      const from = used[0], w = used[used.length - 1] - from + 1;
      return { w: w + 2, on: (i: number, j: number) => (i < w ? (p[j * GLYPH_W + from + i] - lo) / (hi - lo) : 0) };
    });
    let at = Math.round(x - shapes.reduce((s, g) => s + g.w, 0) / 2);
    for (const g of shapes) {
      for (let j = 0; j < GLYPH_H; j++) for (let i = 0; i < g.w; i++) {
        const v = g.on(i, j);
        if (v > 0.12) color.forEach((c, k) => { data[((y + j) * width + at + i) * 4 + k] = 20 + (c - 20) * v; });
      }
      at += g.w;
    }
  }
  return { data, width, height };
}

const XS = Array.from({ length: 14 }, (_, i) => 60 + i * 60);
const list = (rows: string[][]) => draw(rows.flatMap((r, i) => r.map((text, c) => ({ x: XS[c], y: 40 + i * 30, text }))));

test("leest elk getal van 1 tot 20 in de goede kolom", () => {
  const rows = Array.from({ length: 6 }, (_, i) => XS.map((_, c) => String(((i * 14 + c) % 20) + 1)));
  const t = readTable(list(rows))!;
  assert.equal(t.columns.length, 14);
  assert.deepEqual(t.rows.map((r) => r.values.map((v) => (v ? String(v.min) : "?"))), rows);
});

test("leest een bereik, en laat iets anders dan een getal leeg", () => {
  const rows = Array.from({ length: 4 }, () => XS.map(() => "13"));
  rows[1][3] = "12-15";
  rows[2][5] = "--";
  const t = readTable(list(rows))!;
  assert.deepEqual(t.rows[1].values[3], { min: 12, max: 15 });
  assert.equal(t.rows[2].values[5], null);
  assert.deepEqual(t.rows[2].values[6], { min: 13, max: 13 });
});

test("leest een bereik waarvan het streepje de 1 erna raakt", () => {
  const rows = Array.from({ length: 4 }, () => XS.map(() => "14"));
  rows[1][3] = "12~14";
  rows[2][5] = "10~13";
  const t = readTable(list(rows))!;
  assert.deepEqual(t.rows[1].values[3], { min: 12, max: 14 });
  assert.deepEqual(t.rows[2].values[5], { min: 10, max: 13 });
  assert.deepEqual(t.rows[2].values[6], { min: 14, max: 14 });
});

test("een profiel of leeg beeld is geen lijst", () => {
  assert.equal(readTable(draw([])), null);
  assert.equal(readTable(draw(Array.from({ length: 6 }, (_, i) => [100, 300, 500].map((x) => ({ x, y: 40 + i * 30, text: "14" }))).flat())), null);
});

const v = (n: number) => ({ min: n, max: n });
const table: Table = { columns: [0.2, 0.4, 0.6], rows: [{ y: 0.1, values: [v(1), v(2), v(3)] }, { y: 0.2, values: [v(4), null, v(6)] }, { y: 0.3, values: [v(7), v(8), v(9)] }] };
const heads = [{ number: 1, key: "pace" }, { number: 2, key: "stamina" }, { number: 3, key: null }];

test("koppelt rijen op volgorde en laat onleesbare waarden en onbekende kolommen weg", () => {
  assert.deepEqual(assignTable(table, [0.15, 0.24, 0.36], heads), [
    [{ key: "pace", ...v(1) }, { key: "stamina", ...v(2) }], [{ key: "pace", ...v(4) }], [{ key: "pace", ...v(7) }, { key: "stamina", ...v(8) }],
  ]);
});

test("mist het model een speler, dan telt de hoogte; zonder eigen rij blijft het leeg", () => {
  assert.deepEqual(assignTable(table, [0.1, 0.31], heads).map((a) => a[0]?.min), [1, 7]);
  assert.deepEqual(assignTable(table, [0.1, 0.11], heads), [[], []]);
  assert.deepEqual(assignTable(table, [null, 0.6], heads), [[], []]);
});

test("twee kolommen met dezelfde kop tellen allebei niet", () => {
  assert.deepEqual(assignTable(table, [0.1, 0.2, 0.3], [{ number: 1, key: "pace" }, { number: 2, key: "pace" }, { number: 3, key: "vision" }])[0], [{ key: "vision", ...v(3) }]);
});

test("herkent afgekapte kolomkoppen, maar raadt niet", () => {
  const all = ["composure", "command_of_area", "communication", "positioning", "passing", "off_the_ball", "teamwork", "one_on_ones"];
  assert.deepEqual(["Compo...", "Positioni...", "Pas…", "Off The Ball", "Team ... Cl", "One On On..."].map((h) => headingKey(h, all)), ["composure", "positioning", "passing", "off_the_ball", "teamwork", "one_on_ones"]);
  assert.deepEqual(["Com...", "Age", "P", "Apps"].map((h) => headingKey(h, all)), [null, null, null, null]);
});
