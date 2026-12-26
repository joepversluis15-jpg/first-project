// Rekenwerk voor de scoutingkaart: de assen en de namen bij de stippen.

/** Ronde stappen voor een as, van `lo` tot voorbij `hi`. */
export function ticks(lo: number, hi: number, count = 5): number[] {
  const raw = Math.max(hi - lo, 1e-9) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999)!;
  const from = Math.floor(lo / step + 1e-9), to = Math.ceil(hi / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toFixed(6)));
}

type Dot = { x: number; y: number; text: string };
export type Label = { x: number; y: number; anchor: "start" | "end" | "middle" };

/** Namen bij de stippen, eerste in de lijst eerst. Past een naam nergens zonder iets te raken, dan blijft hij weg. */
export function placeLabels(dots: Dot[], box: { left: number; right: number; top: number; bottom: number }, size = 12, gap = 11): (Label | null)[] {
  const taken = dots.map((d) => ({ l: d.x - 7, r: d.x + 7, t: d.y - 7, b: d.y + 7 }));
  return dots.map((d, i) => {
    const w = d.text.length * size * 0.56;
    const options: Label[] = [
      { x: d.x + gap, y: d.y + size * 0.35, anchor: "start" },
      { x: d.x - gap, y: d.y + size * 0.35, anchor: "end" },
      { x: d.x, y: d.y - gap, anchor: "middle" },
      { x: d.x, y: d.y + gap + size * 0.7, anchor: "middle" },
    ];
    for (const o of options) {
      const l = o.anchor === "start" ? o.x : o.anchor === "end" ? o.x - w : o.x - w / 2;
      const r = { l, r: l + w, t: o.y - size * 0.8, b: o.y + size * 0.2 };
      if (r.l < box.left || r.r > box.right || r.t < box.top || r.b > box.bottom) continue;
      if (taken.some((t, j) => j !== i && r.l < t.r && r.r > t.l && r.t < t.b && r.b > t.t)) continue;
      taken.push(r);
      return o;
    }
    return null;
  });
}
