// Rekenwerk voor de scoutingmarkt: waar voor je geld, wat een aankoop met je budget doet, en de kaart van prijs en winst.

/** Vanaf dit verschil noemt het oordeel iemand een versterking (zie verdict.ts). */
export const REAL_GAIN = 0.3;

/**
 * Winst per miljoen. Alleen voor wie echt beter is: anders wint een speler van een ton die niets toevoegt.
 * Null als de prijs onbekend is of de winst te klein. Gratis telt als oneindig veel waar voor je geld.
 */
export function perMillion(diff: number, amount: number | null): number | null {
  if (amount == null || diff < REAL_GAIN) return null;
  return amount <= 0 ? Infinity : diff / (amount / 1_000_000);
}

export type Purchase = { price: number | null; wage: number | null; budget: number | null; room: number | null; sale: { value: number | null; wage: number | null } | null };
export type After = { budget: number | null; room: number | null };

/** Budget en salarisruimte na de aankoop: alleen hij erbij, en als je jouw speler tegelijk verkoopt. Null = niet te zeggen. */
export function afterPurchase(p: Purchase): { alone: After; swap: After | null } {
  const budget = p.budget != null && p.price != null ? p.budget - p.price : null;
  const room = p.room != null && p.wage != null ? p.room - p.wage : null;
  return {
    alone: { budget, room },
    swap: p.sale && {
      budget: budget != null && p.sale.value != null ? budget + p.sale.value : null,
      room: room != null && p.sale.wage != null ? room + p.sale.wage : null,
    },
  };
}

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
