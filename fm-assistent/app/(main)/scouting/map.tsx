"use client";

import { useMemo, useState } from "react";
import { placeLabels, ticks } from "@/lib/market";
import { signed } from "@/lib/format";
import { TONE, last, type Fit } from "./types";

const W = 860, H = 460, L = 44, R = 18, T = 14, B = 38;

/** Winst op jouw speler nu tegenover over drie jaar. Rechtsboven is iemand allebei beter. */
export function GainMap({ fits, selected, onPick }: { fits: Fit[]; selected: string | null; onPick: (id: string, role: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const { dots, xs, ys, x, y } = useMemo(() => {
    const known = fits.filter((f) => f.r.gainNow != null && f.r.gainLater != null);
    const now = known.map((f) => f.r.gainNow!), later = known.map((f) => f.r.gainLater!);
    const xs = ticks(Math.min(-0.5, ...now), Math.max(0.5, ...now)), ys = ticks(Math.min(-0.5, ...later), Math.max(0.5, ...later));
    const x = (v: number) => L + ((v - xs[0]) / (xs.at(-1)! - xs[0])) * (W - L - R);
    const y = (v: number) => H - B - ((v - ys[0]) / (ys.at(-1)! - ys[0])) * (H - T - B);
    const points = known.map((f) => ({ f, x: x(f.r.gainNow!), y: y(f.r.gainLater!), text: last(f.c.name) })).sort((p, q) => q.f.r.gainNow! + q.f.r.gainLater! - p.f.r.gainNow! - p.f.r.gainLater!);
    const labels = placeLabels(points, { left: L, right: W - 4, top: 2, bottom: H - B });
    return { dots: points.map((p, i) => ({ ...p, label: labels[i] })), xs, ys, x, y };
  }, [fits]);
  const unknown = fits.filter((f) => f.r.gainNow == null || f.r.gainLater == null);
  const active = dots.find((d) => d.f.c.id === (hover ?? selected));

  return (
    <section className="card px-3 pb-2 pt-2.5">
      <div className="flex min-h-5 flex-wrap items-baseline gap-x-3 px-1 text-xs">
        <h2 className="text-sm font-semibold">Winst nu en over 3 jaar</h2>
        {active
          ? <span className="tabular text-[var(--text-secondary)]"><strong className="text-[var(--text-primary)]">{active.f.c.name}</strong> · {active.f.r.label} · nu {signed(active.f.r.gainNow!)} · over 3 jaar {signed(active.f.r.gainLater!)}</span>
          : <span className="text-[var(--text-muted)]">Rechtsboven is iemand nu én later beter dan jouw speler</span>}
      </div>
      {dots.length === 0 ? <p className="px-1 py-6 text-sm text-[var(--text-secondary)]">Van geen van deze spelers is de groei bekend. Vul in het dossier hun sterren in.</p> : (
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="group" aria-label="Kaart van winst nu en over drie jaar per gescoute speler" onMouseLeave={() => setHover(null)}>
          <rect x={x(0)} y={T} width={W - R - x(0)} height={y(0) - T} fill="var(--good)" opacity={0.05} />
          {ys.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--track-line)" : "var(--grid)"} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--text-muted)">{v === 0 ? "0" : signed(v)}</text>
            </g>
          ))}
          <line x1={x(0)} x2={x(0)} y1={T} y2={H - B} stroke="var(--track-line)" />
          {xs.map((v) => <text key={v} x={x(v)} y={H - B + 17} textAnchor={v === xs.at(-1) ? "end" : "middle"} fontSize={12} fill="var(--text-muted)">{v === 0 ? "0" : signed(v)}</text>)}
          <text x={(L + W - R) / 2} y={H - 5} textAnchor="middle" fontSize={12} fill="var(--text-secondary)">Winst nu (omhoog: winst over 3 jaar)</text>
          <text x={W - R - 8} y={T + 14} textAnchor="end" fontSize={12} fill="var(--good)">nu en later beter</text>
          <text x={L + 8} y={T + 14} fontSize={12} fill="var(--text-secondary)">talent voor later</text>
          <text x={W - R - 8} y={H - B - 8} textAnchor="end" fontSize={12} fill="var(--text-secondary)">alleen nu beter</text>
          {dots.map(({ f: { c, r }, x: cx, y: cy, text, label }) => {
            const on = c.id === selected, hot = on || c.id === hover;
            return (
              <g key={c.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${c.name}, ${r.label}, nu ${signed(r.gainNow!)}, over drie jaar ${signed(r.gainLater!)}`} className="group cursor-pointer outline-none"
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
        {unknown.length > 0 && <span className="text-[var(--text-muted)]">Niet te vergelijken: {unknown.map((f) => last(f.c.name)).join(", ")}</span>}
      </div>
    </section>
  );
}
