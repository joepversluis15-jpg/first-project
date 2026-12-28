// Leest de sterren van FM uit de pixels van een screenshot. Een AI-model telt zulke kleine sterren niet, maar schat ze.
// Goud is wat je scouts zeker weten, wit is wat er nog bij kan, een grijze rand is leeg.

export type Pixels = { data: ArrayLike<number>; width: number; height: number };
/** Vijf sterren op een rij. min = goud, max = goud plus wit. x en y zijn het midden van de eerste ster. */
export type Strip = { x: number; y: number; pitch: number; min: number; max: number };
/** Regel met sterren, van links naar rechts; y als deel van de hoogte (0-1). */
export type StarRow = { y: number; strips: { min: number; max: number }[] };

const gold = (r: number, g: number, b: number) => r > 170 && g > 110 && g < 215 && b < 140 && r - b > 80 && r - g > 25;
const white = (r: number, g: number, b: number) => r > 150 && g > 150 && b > 165 && b >= r && b - r < 60;

// Een ster met de punt naar boven, straal 1. De rand is bij goud, wit en leeg lichter dan de achtergrond.
const CORNERS = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 0.88;
  return [r * Math.cos(a), r * Math.sin(a)] as const;
});
const EDGE = CORNERS.flatMap(([x, y], i) => {
  const [u, v] = CORNERS[(i + 1) % 10];
  return [[x, y], [(x + u) / 2, (y + v) / 2]] as const;
});
// Net buiten de ster, tussen de punten.
const OUTSIDE = Array.from({ length: 5 }, (_, i) => -Math.PI / 2 + ((2 * i + 1) * Math.PI) / 5).flatMap((a) =>
  [[0.8, 0], [1, 0], [0.95, 0.2], [0.95, -0.2]].map(([r, d]) => [r * Math.cos(a + d), r * Math.sin(a + d)] as const));
const POINTS = [...EDGE.map(([x, y]) => [x, y, 1 / EDGE.length] as const), ...OUTSIDE.map(([x, y]) => [x, y, -1 / OUTSIDE.length] as const)];
const WEIGHT = Math.sqrt(POINTS.reduce((s, p) => s + p[2] ** 2, 0));

type Blob = { x0: number; x1: number; y0: number; y1: number };

/** Aaneengesloten gouden vlekken die een ster kunnen zijn. Ruim genomen: het raster beslist. */
function blobs({ data, width, height }: Pixels): Blob[] {
  const on = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < on.length; i++, p += 4) if (gold(data[p], data[p + 1], data[p + 2])) on[i] = 1;
  const out: Blob[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    on[i] = 0;
    const b = { x0: width, x1: 0, y0: height, y1: 0 }, todo = [i];
    let n = 0;
    while (todo.length) {
      const q = todo.pop()!, x = q % width, y = (q - x) / width;
      n++;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = x + dx, v = y + dy, k = v * width + u;
        if (u >= 0 && v >= 0 && u < width && v < height && on[k]) { on[k] = 0; todo.push(k); }
      }
    }
    const h = b.y1 - b.y0 + 1, w = b.x1 - b.x0 + 1, full = n / (w * h);
    // Sterren kunnen aan elkaar vastzitten, dus de breedte mag tot vijf sterren zijn.
    if (h >= 6 && h <= 60 && w >= h * 0.6 && w <= h * 6.5 && full > 0.3 && full < 0.95) out.push(b);
  }
  return out;
}

export function findStrips(img: Pixels): Strip[] {
  const { data, width, height } = img;
  const light = new Float32Array(width * height);
  for (let i = 0, p = 0; i < light.length; i++, p += 4) light[i] = Math.max(data[p], data[p + 1], data[p + 2]);
  /** Helderheid tussen de pixels in. */
  const at = (x: number, y: number) => {
    const u = Math.floor(x), v = Math.floor(y), a = x - u, b = y - v;
    if (u < 0 || v < 0 || u + 1 >= width || v + 1 >= height) return 0;
    const k = v * width + u;
    return (light[k] * (1 - a) + light[k + 1] * a) * (1 - b) + (light[k + width] * (1 - a) + light[k + width + 1] * a) * b;
  };
  /** Lijkt dit op een ster? 1 is perfect, 0 is niets. Telt de vorm, niet hoe fel hij is, zodat een grijze rand even zwaar weegt als goud. */
  const likeness = (cx: number, cy: number, r: number) => {
    let sum = 0, square = 0, match = 0;
    for (const [x, y, w] of POINTS) {
      const l = at(cx + x * r, cy + y * r);
      sum += l; square += l * l; match += l * w;
    }
    const spread = Math.sqrt(Math.max(0, square - (sum * sum) / POINTS.length));
    return match / (WEIGHT * Math.max(spread, 6 * Math.sqrt(POINTS.length)));
  };
  /** Welk deel van een halve ster heeft deze kleur? Alleen de kern telt, de randen zijn vermengd. */
  const fill = (cx: number, cy: number, r: number, side: 1 | -1, is: typeof gold) => {
    let hit = 0, all = 0;
    for (const dy of [-0.15, 0, 0.15, 0.3]) for (const dx of [0.2, 0.32, 0.44]) {
      const x = Math.round(cx + side * dx * r), y = Math.round(cy + dy * r), p = (y * width + x) * 4;
      all++;
      if (x >= 0 && y >= 0 && x < width && y < height && is(data[p], data[p + 1], data[p + 2])) hit++;
    }
    return hit / all;
  };

  const strips: Strip[] = [];
  for (const b of blobs(img).sort((a, c) => a.x0 - c.x0)) {
    const h = b.y1 - b.y0 + 1, y0 = (b.y0 + b.y1) / 2;
    if (strips.some((s) => Math.abs(s.y - y0) < s.pitch / 2 && b.x0 > s.x - s.pitch / 2 && b.x0 < s.x + 4.5 * s.pitch)) continue;
    let best = { score: 0, x: 0, y: 0, pitch: 0 };
    for (let pitch = h * 0.95; pitch <= Math.max(h * 1.6, h + 6); pitch += 0.25) {
      const r = pitch * 0.48;
      for (let x = b.x0 + r - 1.5; x <= b.x0 + r + 1; x += 0.5) for (let y = y0 - 1.5; y <= y0 + 1.5; y += 0.5) {
        if (x + 4 * pitch + r > width + 1) continue; // afgesneden: de rest is niet te zien
        let score = 0;
        for (let i = 0; i < 5; i++) {
          const s = likeness(x + i * pitch, y, r);
          if (s < 0.3) { score = 0; break; } // alle vijf moeten er staan
          score += s / 5;
        }
        if (score > best.score) best = { score, x, y, pitch };
      }
    }
    if (best.score < 0.55) continue;
    const { x, y, pitch } = best;
    // De afstand is niet op de honderdste pixel bekend: schuif per ster nog iets bij, zodat halve sterren kloppen.
    const centers = [0, 1, 2, 3, 4].map((i) => {
      const c = x + i * pitch;
      return [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75].map((d) => ({ c: c + d, s: likeness(c + d, y, pitch * 0.48) })).reduce((a, z) => (z.s > a.s + 0.005 ? z : a)).c;
    });
    const halves = Array.from({ length: 10 }, (_, i) => {
      const spot = [centers[Math.floor(i / 2)], y, pitch / 2, i % 2 ? 1 : -1] as const;
      return fill(...spot, gold) >= 0.4 ? "g" : fill(...spot, white) >= 0.4 ? "w" : ".";
    }).join("");
    const m = halves.match(/^(g+)(w*)\.*$/);
    if (m) strips.push({ x, y, pitch, min: m[1].length / 2, max: (m[1].length + m[2].length) / 2 });
  }
  return strips;
}

/** Alle regels met sterren, van boven naar beneden. */
export function starRows(img: Pixels): StarRow[] {
  const rows: Strip[][] = [];
  for (const s of findStrips(img).sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - s.y) <= s.pitch * 0.4) row.push(s);
    else rows.push([s]);
  }
  return rows.map((r) => ({ y: r[0].y / img.height, strips: r.sort((a, b) => a.x - b.x).map(({ min, max }) => ({ min, max })) }));
}

/** Beste schatting uit goud en wit: het midden, naar beneden afgerond op een halve ster. */
export const estimate = ({ min, max }: { min: number; max: number }) => Math.floor(min + max) / 2;

/**
 * Zoekt bij elke speler zijn regel sterren. Alleen regels met precies twee keer vijf sterren tellen: staat er minder,
 * dan is een kolom afgesneden of niet in beeld, en dan is niets beter dan een gok. `ys`: hoogte van elke naam (0-1).
 */
export function assignRows(ys: (number | null)[], rows: StarRow[]): (StarRow | null)[] {
  const full = rows.filter((r) => r.strips.length === 2);
  if (ys.length === 1) return [full[0] ?? null]; // profiel: de sterren staan bovenaan, los van de hoogte van de naam
  const order = ys.map((y, i) => ({ y: y ?? NaN, i }));
  const sorted = order.every((o, i) => Number.isFinite(o.y) && (i === 0 || o.y > order[i - 1].y));
  if (full.length === ys.length && sorted) return full;
  const gaps = full.slice(1).map((r, i) => r.y - full[i].y).sort((a, b) => a - b);
  const reach = (gaps[Math.floor(gaps.length / 2)] ?? 0.04) * 0.4;
  const near = ys.map((y) => (y == null ? null : full.filter((r) => Math.abs(r.y - y) <= reach).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0] ?? null));
  // Twee spelers op dezelfde regel kan niet: dan is van geen van beide zeker dat het klopt.
  return near.map((r, i) => (r && near.some((q, j) => j !== i && q === r) ? null : r));
}
