"use client";

import { useMemo, useState } from "react";
import { REAL_GAIN, placeLabels, ticks } from "@/lib/market";
import { nl, signed } from "@/lib/format";
import { TONE, last, type Fit } from "./types";

const W = 860, H = 420, L = 44, R = 18, T = 14, B = 38;

/** Prijs tegenover winst op jouw speler. Hoe hoger en hoe meer naar links, hoe beter de koop. */
export function MarketMap({ fits, budget, selected, onPick }: { fits: Fit[]; budget: number | null; selected: string | null; onPick: (id: string, role: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const { dots, xs, ys, x, y } = useMemo(() => {
    const known = fits.filter((f) => f.c.amount != null);
    const mln = known.map((f) => f.c.amount! / 1e6), diff = known.map((f) => f.r.verdict.diff);
    const xs = ticks(0, Math.max(5, ...mln)), ys = ticks(Math.min(0, ...diff), Math.max(1, ...diff));
    const x = (v: number) => L + (v / xs.at(-1)!) * (W - L - R);
    const y = (v: number) => H - B - ((v - ys[0]) / (ys.at(-1)! - ys[0])) * (H - T - B);
    const points = known.map((f, i) => ({ f, x: x(mln[i]), y: y(diff[i]), text: last(f.c.name) })).sort((p, q) => q.f.r.verdict.diff - p.f.r.verdict.diff);
    const labels = placeLabels(points, { left: L, right: W - 4, top: 2, bottom: H - B });
    return { dots: points.map((p, i) => ({ ...p, label: labels[i] })), xs, ys, x, y };
  }, [fits]);
  const noPrice = fits.filter((f) => f.c.amount == null);
  const active = dots.find((d) => d.f.c.id === (hover ?? selected));
  const cap = budget != null && budget > 0 && budget / 1e6 < xs.at(-1)! ? x(budget / 1e6) : null;

  return (
    <section className="card px-3 pb-2 pt-2.5">
      <div className="flex min-h-5 flex-wrap items-baseline gap-x-3 px-1 text-xs">
        <h2 className="text-sm font-semibold">Prijs tegenover winst</h2>
        {active
          ? <span className="tabular text-[var(--text-secondary)]"><strong className="text-[var(--text-primary)]">{active.f.c.name}</strong> · {active.f.r.label} · {signed(active.f.r.verdict.diff)} · {active.f.c.price}</span>
          : <span className="text-[var(--text-muted)]">Linksboven staat de beste koop</span>}
      </div>
      {dots.length === 0 ? <p className="px-1 py-6 text-sm text-[var(--text-secondary)]">Van geen van deze spelers is de prijs bekend.</p> : (
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="group" aria-label="Kaart van prijs en winst per gescoute speler" onMouseLeave={() => setHover(null)}>
          <rect x={L} y={T} width={W - L - R} height={Math.max(0, y(REAL_GAIN) - T)} fill="var(--good)" opacity={0.05} />
          <text x={W - R - 8} y={y(REAL_GAIN) - 7} textAnchor="end" fontSize={12} fill="var(--good)">versterking</text>
          {ys.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--track-line)" : "var(--grid)"} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--text-muted)">{v === 0 ? "0" : signed(v)}</text>
            </g>
          ))}
          {xs.map((v) => <text key={v} x={x(v)} y={H - B + 17} textAnchor={v === xs.at(-1) ? "end" : "middle"} fontSize={12} fill="var(--text-muted)">{v === 0 ? "£0" : `£${nl(v, Number.isInteger(v) ? 0 : 1)}M`}</text>)}
          <text x={(L + W - R) / 2} y={H - 5} textAnchor="middle" fontSize={12} fill="var(--text-secondary)">Prijs (bovenkant van het bereik)</text>
          {cap != null && <g><line x1={cap} x2={cap} y1={T} y2={H - B} stroke="var(--text-secondary)" strokeDasharray="6 4" strokeWidth={1.5} /><text x={cap + 5} y={T + 12} fontSize={12} fill="var(--text-secondary)">je budget</text></g>}
          {dots.map(({ f: { c, r }, x: cx, y: cy, text, label }) => {
            const on = c.id === selected, hot = on || c.id === hover;
            return (
              <g key={c.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${c.name}, ${r.label}, winst ${signed(r.verdict.diff)}, ${c.price}`} className="group cursor-pointer outline-none"
                onClick={() => onPick(c.id, r.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(c.id, r.key); } }}
                onMouseEnter={() => setHover(c.id)} onFocus={() => setHover(c.id)} onBlur={() => setHover(null)}>
                <circle cx={cx} cy={cy} r={15} fill="transparent" />
                <circle cx={cx} cy={cy} r={12} fill="var(--accent)" opacity={hot ? 0.18 : 0} />
                <circle cx={cx} cy={cy} r={hot ? 7.5 : 6} fill={on ? "var(--accent-fill)" : TONE[r.verdict.tone]} stroke={c.shortlist ? "var(--series-4)" : "var(--surface-1)"} strokeWidth={c.shortlist ? 3 : 2} />
                {label && <text x={label.x} y={label.y} textAnchor={label.anchor} fontSize={12} fontWeight={on ? 600 : 400} fill="var(--text-primary)">{text}</text>}
              </g>
            );
          })}
        </svg>
      )}
      <div className="flex flex-wrap items-center gap-x-4 px-1 text-xs text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[var(--good)]" />Beter of talent</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[var(--text-secondary)]" />Zelfde niveau of reserve</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[var(--critical)]" />Geen verbetering</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-2 ring-[var(--series-4)]" />Shortlist</span>
        {noPrice.length > 0 && <span className="text-[var(--text-muted)]">Prijs onbekend: {noPrice.map((f) => last(f.c.name)).join(", ")}</span>}
      </div>
    </section>
  );
}
