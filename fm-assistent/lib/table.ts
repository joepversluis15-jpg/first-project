// Leest de attributen uit een lijst van FM (zoekscherm, shortlist) uit de pixels. Een AI-model schuift in zulke lange rijen
// kolommen door en verzint waarden. FM tekent elk cijfer altijd hetzelfde, dus herkennen op vorm is zeker.
import type { Pixels } from "./stars";
import { GLYPHS, GLYPH_H, GLYPH_W } from "./glyphs.ts";

export type Value = { min: number; max: number };
/** Kolommen van links naar rechts (x als deel van de breedte) en per rij hun waarden; null is leeg of niet te lezen. */
export type Table = { columns: number[]; rows: { y: number; values: (Value | null)[] }[] };

// FM kleurt hoge attributen geel en groen. Aan die kleuren zijn de rijen te vinden; de sterren zijn oranjer.
const colored = (r: number, g: number, b: number) =>
  (r > 170 && g > 150 && b < 110 && r - b > 90 && g - b > 80 && r - g < 60) || (g > 150 && g - r > 60 && g - b > 60);

/** `shifted`: hetzelfde teken een halve pixel naar links en rechts, want FM tekent niet altijd precies op een pixel. */
export type Glyph = { x0: number; x1: number; patch: number[]; shifted: number[][] };
export type Token = { x: number; glyphs: Glyph[] };

/** Hoogtes van de rijen met cijfers. */
export function digitRows({ data, width, height }: Pixels): { y0: number; y1: number }[] {
  const out: { y0: number; y1: number }[] = [];
  let start = -1;
  for (let y = 0; y <= height; y++) {
    const cells = new Set<number>();
    if (y < height) for (let x = 0, p = y * width * 4; x < width; x++, p += 4) if (colored(data[p], data[p + 1], data[p + 2])) cells.add(Math.floor(x / 30));
    const on = cells.size >= 5;
    if (on && start < 0) start = y;
    if (!on && start >= 0) {
      if (y - start >= 7 && y - start <= 40) out.push({ y0: start, y1: y - 1 });
      start = -1;
    }
  }
  return out;
}

/** Knipt een rij in losse tekens, en voegt tekens die dicht bij elkaar staan samen tot een getal of woord. */
export function tokens({ data, width, height }: Pixels, y0: number, y1: number): Token[] {
  const h = y1 - y0 + 1;
  const light = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    const p = (y * width + x) * 4;
    return Math.max(data[p], data[p + 1], data[p + 2]);
  };
  const back = Array.from({ length: width }, (_, x) => Math.min(light(x, y0 - 3), light(x, y1 + 3), 120));
  const lit = Array.from({ length: width }, (_, x) => {
    let top = 0, frame = true;
    for (let y = y0 - 2; y <= y1 + 2; y++) {
      const l = light(x, y) - back[x];
      if (y >= y0 && y <= y1) top = Math.max(top, l);
      if (l < 45) frame = false;
    }
    return frame ? 0 : top; // een kader om het getal telt niet mee
  });
  const parts: { x0: number; x1: number; peak: number }[] = [];
  for (let x = 0; x < width; x++) {
    if (lit[x] < 42) continue;
    const from = x;
    let peak = 0;
    while (x < width && lit[x] >= 42) peak = Math.max(peak, lit[x++]);
    // In "11", "14" en "17" raken de cijfers elkaar soms net: knip op het donkerste punt.
    const cut = (x0: number, x1: number) => {
      const w = x1 - x0 + 1;
      let at = -1;
      if (w > h * 0.78) for (let c = x0 + Math.floor(w * 0.25); c <= x1 - Math.floor(w * 0.25); c++) if (at < 0 || lit[c] < lit[at]) at = c;
      if (at >= 0 && lit[at] < peak * 0.7) { cut(x0, at - 1); cut(at + 1, x1); return; }
      // Een streepje dat tegen een 7 aan staat ("7-10"): alles rechts van de knip ligt dan halverwege de hoogte.
      if (w > h) for (let c = x0 + Math.floor(w * 0.4); c < x1 - 1; c++) {
        let dash = true;
        for (let y = y0; y <= y1 && dash; y++) if ((y - y0 < h * 0.4 || y - y0 > h * 0.85) && Array.from({ length: x1 - c }, (_, i) => light(c + 1 + i, y) - back[c + 1 + i]).some((l) => l > peak * 0.5)) dash = false;
        if (dash) { cut(x0, c); parts.push({ x0: c + 1, x1, peak }); return; }
      }
      parts.push({ x0, x1, peak: Math.max(...lit.slice(x0, x1 + 1)) });
    };
    cut(from, x - 1);
  }
  type Part = (typeof parts)[number];
  const toGlyph = (part: Part): Glyph => {
    // Middelpunt en hoogte bepalen het raster: zo blijven een smalle 1 en een brede 4 verschillend.
    const step = h / GLYPH_H;
    const at = (x: number, y: number) => (x < part.x0 || x > part.x1 ? 0 : Math.max(0, light(x, y) - back[Math.max(0, Math.min(width - 1, x))]));
    const patchAt = (c: number) => {
      const patch: number[] = [];
      for (let j = 0; j < GLYPH_H; j++) for (let i = 0; i < GLYPH_W; i++) {
      const fx = c + (i - (GLYPH_W - 1) / 2) * step, fy = y0 - 0.5 + (j + 0.5) * step;
      const u = Math.floor(fx), v = Math.floor(fy), a = fx - u, b = fy - v;
      patch.push((at(u, v) * (1 - a) + at(u + 1, v) * a) * (1 - b) + (at(u, v + 1) * (1 - a) + at(u + 1, v + 1) * a) * b);
      }
      return patch;
    };
    const c = (part.x0 + part.x1) / 2;
    return { x0: part.x0, x1: part.x1, patch: patchAt(c), shifted: [patchAt(c - 0.5), patchAt(c + 0.5)] };
  };
  // Een streepje dat tegen de 1 erna aan staat ("12-14"): links ligt alles halverwege de hoogte, rechts blijft iets smals over.
  // Alleen knippen als het geheel op geen enkel cijfer lijkt, want een 4 begint links ook halverwege.
  const split = (part: Part): Part[] => {
    const { x0, x1, peak } = part;
    const middle = (x: number) => {
      for (let y = y0; y <= y1; y++) if ((y - y0 < h * 0.4 || y - y0 > h * 0.85) && light(x, y) - back[x] > peak * 0.5) return false;
      return true;
    };
    let c = x0 - 1;
    while (c + 1 < x1 && middle(c + 1)) c++;
    if (c - x0 + 1 < h * 0.2 || x1 - c > h * 0.65 || x1 - x0 + 1 <= h * 0.7) return [part];
    const whole = toGlyph(part);
    return classify(whole.patch, ...whole.shifted).score < 0.7 ? [{ x0, x1: c, peak }, { x0: c + 1, x1, peak }] : [part];
  };
  const out: Token[] = [];
  let last = -Infinity;
  for (const part of parts.filter((p) => p.peak >= 60).flatMap(split)) {
    const glyph = toGlyph(part);
    if (part.x0 - last <= h * 0.55 && out.length) out[out.length - 1].glyphs.push(glyph);
    else out.push({ x: 0, glyphs: [glyph] });
    last = part.x1;
  }
  for (const t of out) t.x = (t.glyphs[0].x0 + t.glyphs[t.glyphs.length - 1].x1) / 2;
  return out;
}

export function similarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  sa /= n; sb /= n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - sa, y = b[i] - sb; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.sqrt(aa * bb || 1);
}

/** Welk cijfer is dit, en hoe zeker? `margin` is het verschil met de nummer twee. */
export function classify(...patches: number[][]): { char: string; score: number; margin: number } {
  let best = { char: "", score: -1 }, second = -1;
  for (const [char, shapes] of GLYPHS) {
    const s = Math.max(...shapes.flatMap((g) => patches.map((p) => similarity(p, g))));
    if (s > best.score) { second = best.score; best = { char, score: s }; } else if (s > second) second = s;
  }
  return { ...best, margin: best.score - second };
}

/** Getal of bereik ("12", "7-10") van 1 tot 20; null als er een teken bij zit dat geen cijfer is. */
export function parse(token: Token, h: number): { value: Value; score: number } | null {
  if (token.glyphs.length > 5) return null;
  let text = "", score = 1;
  for (const g of token.glyphs) {
    const rows = Array.from({ length: GLYPH_H }, (_, j) => Math.max(...g.patch.slice(j * GLYPH_W, (j + 1) * GLYPH_W)));
    const peak = Math.max(...rows), on = rows.map((v, j) => (v > peak * 0.5 ? j : -1)).filter((j) => j >= 0);
    if (on.length <= 3 && on[0] >= GLYPH_H * 0.35 && on[on.length - 1] <= GLYPH_H * 0.85 && g.x1 - g.x0 + 1 >= h * 0.2) { text += "-"; continue; }
    const c = classify(g.patch, ...g.shifted);
    if (c.score < 0.88 || c.margin < 0.04) return null;
    text += c.char;
    score = Math.min(score, c.score);
  }
  const m = text.match(/^(\d{1,2})(?:-(\d{1,2}))?$/);
  if (!m || m[1][0] === "0") return null;
  const min = Number(m[1]), max = Number(m[2] ?? m[1]);
  return min >= 1 && max <= 20 && min <= max ? { value: { min, max }, score } : null;
}

/** De tabel met attributen, of null als dit geen lijst is (een profiel heeft hooguit een paar getallen naast elkaar). */
export function readTable(img: Pixels): Table | null {
  const rows = digitRows(img).map(({ y0, y1 }) => {
    const h = y1 - y0 + 1;
    return { y: (y0 + y1) / 2, h, cells: tokens(img, y0, y1).flatMap((t) => { const p = parse(t, h); return p ? [{ x: t.x, ...p }] : []; }) };
  }).filter((r) => r.cells.length >= 10);
  if (!rows.length) return null;
  const h = rows[Math.floor(rows.length / 2)].h;
  // Losse getallen staan recht onder elkaar; een bereik ("12-15") steekt naar rechts uit en hoort bij de dichtstbijzijnde kolom.
  const single = (c: { value: Value }) => c.value.min === c.value.max;
  const singles = rows.flatMap((r) => r.cells.filter(single).map((c) => c.x));
  const loose = rows.flatMap((r) => r.cells.filter((c) => !single(c) && !singles.some((x) => Math.abs(x - c.x) <= h * 1.4)).map((c) => c.x));
  const all = [...singles, ...loose].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const x of all) {
    const g = groups[groups.length - 1];
    if (g && x - g[g.length - 1] <= h * 0.5) g.push(x);
    else groups.push([x]);
  }
  const read = (r: (typeof rows)[number], x: number) =>
    r.cells.filter((c) => Math.abs(c.x - x) <= h * (single(c) ? 0.7 : 1.4)).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]?.value ?? null;
  // Een echte kolom staat in minstens de helft van de rijen; wat losse getallen in een clubnaam of logo niet.
  const columns = groups.map((g) => g[Math.floor(g.length / 2)]).filter((x) => rows.filter((r) => read(r, x)).length >= rows.length * 0.5);
  if (columns.length < 8) return null;
  return { columns: columns.map((x) => x / img.width), rows: rows.map((r) => ({ y: r.y / img.height, values: columns.map((x) => read(r, x)) })) };
}

/** Het attribuut bij een (vaak afgekapte) kolomkop, bv. "Acceler..." of "Off The"; null als er geen of meer dan één past. */
export function headingKey<K extends string>(heading: string, keys: readonly K[]): K | null {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const h = plain(heading.split(/…|\.\./)[0]); // na de puntjes kan nog een stukje van de volgende kop staan
  if (h.length < 3) return null;
  const fits = keys.filter((k) => plain(k).startsWith(h));
  return fits.length === 1 ? fits[0] : null;
}

/**
 * Zet de tabel om naar attributen per speler. `ys`: hoogte van elke naam (0-1). `headings`: welk attribuut boven kolom 1, 2, …
 * staat. Bij twijfel (dubbele kop, speler zonder eigen rij) blijft het leeg.
 */
export function assignTable<K extends string>(table: Table, ys: (number | null)[], headings: { number: number; key: K | null }[]): { key: K; min: number; max: number }[][] {
  const keys = table.columns.map((_, i) => {
    const here = headings.filter((h) => h.number === i + 1 && h.key);
    const key = here[0]?.key ?? null;
    return here.length === 1 && headings.filter((h) => h.key === key).length === 1 ? key : null;
  });
  const { rows } = table;
  const sorted = ys.every((y, i) => y != null && (i === 0 || y > (ys[i - 1] ?? 1)));
  const gaps = rows.slice(1).map((r, i) => r.y - rows[i].y).sort((a, b) => a - b);
  const reach = (gaps[Math.floor(gaps.length / 2)] ?? 1) * 0.4;
  const near = rows.length === ys.length && sorted ? rows : ys.map((y) => (y == null ? null
    : rows.filter((r) => Math.abs(r.y - y) <= reach).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0] ?? null));
  return near.map((row, i) => {
    if (!row || near.some((r, j) => j !== i && r === row)) return [];
    return keys.flatMap((key, c) => { const v = row.values[c]; return key && v ? [{ key, ...v }] : []; });
  });
}
