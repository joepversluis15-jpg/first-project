"use client";

import Link from "next/link";
import { useState } from "react";
import type { Axis, Distribution } from "@/lib/profile";
import { nl } from "@/lib/format";
import { chip, pctColor } from "./ui";

const num = (v: number) => nl(v, Number.isInteger(v) ? 0 : 1);

// ---------------------------------------------------------------- radar

const W = 480, H = 344, CX = W / 2, CY = H / 2, R = 112;
const angle = (i: number, n: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
const at = (i: number, n: number, r: number) => [CX + Math.cos(angle(i, n)) * r, CY + Math.sin(angle(i, n)) * r] as const;
const ring = (n: number, pct: number) => Array.from({ length: n }, (_, i) => at(i, n, (R * pct) / 100).join()).join(" ");
const shape = (axes: Axis[]) => axes.map((a, i) => at(i, axes.length, (R * Math.max(3, a.pct)) / 100).join()).join(" ");

/**
 * Speler tegenover de basisspelers op zijn positie in de competitie. De afstand tot het midden is het percentiel:
 * de streeplijn halverwege is de middelste basisspeler, de buitenrand de beste. Met `other` twee spelers over elkaar.
 */
export function Radar({ axes, other, names, compact }: { axes: Axis[]; other?: Axis[]; names?: [string, string]; /** smal paneel: grotere letters in de tekening */ compact?: boolean }) {
  const [on, setOn] = useState<number | null>(null);
  const n = axes.length;
  if (n < 3) return <p className="text-sm text-[var(--text-secondary)]">Te weinig attributen bekend voor een radar.</p>;
  const active = on != null ? axes[on] : null;
  const summary = axes.map((a, i) => `${a.label} ${num(a.value)}, beter dan ${a.pct}%${other ? ` (${names?.[1]} ${num(other[i].value)}, ${other[i].pct}%)` : ""}`).join("; ");
  return (
    <figure>
      <svg viewBox={compact ? `-16 0 ${W + 32} ${H}` : `0 0 ${W} ${H}`} className={`mx-auto block w-full ${compact ? "max-w-[16rem]" : "max-w-[34rem]"}`} role="img" aria-label={`Radar. ${summary}`} onMouseLeave={() => setOn(null)}>
        <polygon points={ring(n, 100)} fill="var(--surface-2)" stroke="var(--track-line)" />
        {[25, 75].map((p) => <polygon key={p} points={ring(n, p)} fill="none" stroke="var(--grid)" />)}
        {axes.map((a, i) => { const [x, y] = at(i, n, R); return <line key={a.key} x1={CX} y1={CY} x2={x} y2={y} stroke={on === i ? "var(--track-line)" : "var(--grid)"} />; })}
        <polygon points={ring(n, 50)} fill="none" stroke="var(--text-muted)" strokeDasharray="3 4" />
        <polygon points={shape(axes)} fill="var(--series-1)" fillOpacity={other ? 0.18 : 0.3} stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
        {other && <polygon points={shape(other)} fill="var(--series-2)" fillOpacity={0.16} stroke="var(--series-2)" strokeWidth={2} strokeLinejoin="round" />}
        {[axes, ...(other ? [other] : [])].map((set, s) => set.map((a, i) => {
          const [x, y] = at(i, n, (R * Math.max(3, a.pct)) / 100);
          return <circle key={`${s}${a.key}`} cx={x} cy={y} r={on === i ? 6 : 4} fill={s ? "var(--series-2)" : "var(--series-1)"} stroke="var(--surface-1)" strokeWidth={2} />;
        }))}
        {axes.map((a, i) => {
          const [x, y] = at(i, n, R + 18);
          const c = Math.cos(angle(i, n)), s = Math.sin(angle(i, n));
          const anchor = c > 0.2 ? "start" : c < -0.2 ? "end" : "middle";
          const top = Math.abs(c) <= 0.2 ? (s < 0 ? -14 : 10) : 0;
          return (
            <g key={a.key} textAnchor={anchor} opacity={on == null || on === i ? 1 : 0.55}>
              <text x={x} y={y + top - 2} fontSize={compact ? 17 : 13} fill="var(--text-secondary)">{a.label}</text>
              <text x={x} y={y + top + (compact ? 19 : 16)} fontSize={compact ? 23 : 19} fontWeight={600} className="display" fill={other ? "var(--text-primary)" : pctColor(a.pct)}>
                {num(a.value)}{other ? ` · ${num(other[i].value)}` : <tspan fontSize={compact ? 16 : 12} fontWeight={400} fill="var(--text-muted)" dx={5}>{a.pct}%</tspan>}
              </text>
            </g>
          );
        })}
        {/* Ruime vlakken om aan te wijzen, groter dan de punten zelf. */}
        {axes.map((a, i) => {
          const step = Math.PI / n, r = R + 60;
          const p = (d: number) => `${CX + Math.cos(angle(i, n) + d) * r},${CY + Math.sin(angle(i, n) + d) * r}`;
          return <polygon key={a.key} points={`${CX},${CY} ${p(-step)} ${p(step)}`} fill="transparent" onMouseEnter={() => setOn(i)} onClick={() => setOn(i)} />;
        })}
      </svg>
      {other && names && (
        <div className="flex justify-center gap-5 text-xs text-[var(--text-secondary)]">
          {names.map((x, i) => <span key={x} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: `var(--series-${i + 1})` }} />{x}</span>)}
        </div>
      )}
      {/* Vaste hoogte: er verspringt niets als je over de radar beweegt. */}
      <figcaption className="mt-1 min-h-9 text-center text-xs text-[var(--text-muted)]">
        {active
          ? other
            ? <>{active.label}: {names?.[0]} is beter dan {active.pct}%, {names?.[1]} dan {other[on!].pct}% van de basisspelers</>
            : <><strong className="text-[var(--text-primary)]">{active.label}</strong>: beter dan {active.pct}% van de basisspelers{active.parts.length > 0 && <><br />{active.parts.map((p) => `${p.label} ${num(p.value)} (${p.pct}%)`).join(" · ")}</>}</>
          : compact ? other ? <>Streeplijn = de middelste basisspeler in je competitie.</> : <>Streeplijn = de middelste basisspeler. Percentage = van zoveel is hij beter.</>
          : <>Streeplijn = de middelste basisspeler op deze positie, buitenrand = de beste.{!other && <><br />Het percentage: van zoveel basisspelers is hij beter.</>}</>}
      </figcaption>
    </figure>
  );
}

/** Radar met keuze: de acht hoeken van FM, of alleen wat volgens de tests wedstrijden wint. */
export function PlayerRadar({ profile, counting, compact, spread }: { profile: Axis[]; counting: Axis[]; compact?: boolean; /** derde keuze: de verdeling over de competitie */ spread?: React.ReactNode }) {
  const [mode, setMode] = useState<"fm" | "telt" | "verdeling">(profile.length >= 3 ? "fm" : "telt");
  return (
    <div>
      {(profile.length >= 3 || spread) && (
        <div className="seg mb-1">
          {profile.length >= 3 && <button type="button" className={chip(mode === "fm")} aria-pressed={mode === "fm"} onClick={() => setMode("fm")}>FM-profiel</button>}
          <button type="button" className={chip(mode === "telt")} aria-pressed={mode === "telt"} onClick={() => setMode("telt")} title="De acht attributen die op deze rol het meest opleveren volgens de tests op FM-Arena">Wat telt</button>
          {spread && <button type="button" className={chip(mode === "verdeling")} aria-pressed={mode === "verdeling"} onClick={() => setMode("verdeling")}>Verdeling</button>}
        </div>
      )}
      {mode === "verdeling" ? spread : <Radar key={mode} compact={compact} axes={mode === "fm" ? profile : counting} />}
    </div>
  );
}

// ---------------------------------------------------------------- verdeling

/** Alle basisspelers op deze positie, verdeeld over hun score, met de plek van deze speler erin. */
export function Spread({ d, now, future, pct }: { d: Distribution; now: number; future: number | null; pct: number | null }) {
  const lo = Math.min(d.from, Math.floor(now * 2) / 2, Math.floor((future ?? now) * 2) / 2);
  const hi = Math.max(d.from + d.counts.length * d.step, now + 0.25, (future ?? now) + 0.25);
  const w = 480, h = 84, base = 100;
  const x = (v: number) => 8 + ((v - lo) / (hi - lo)) * (w - 16);
  const max = Math.max(...d.counts);
  const later = future != null && Math.abs(future - now) >= 0.1 ? future : null;
  const mark = (v: number, text: string, left: boolean, dash?: boolean) => {
    const edge = left ? x(v) < 118 : x(v) > w - 118; // tekst binnen beeld houden
    const l = edge ? !left : left;
    return (
      <g>
        <line x1={x(v)} x2={x(v)} y1={6} y2={base} stroke="var(--series-1)" strokeWidth={2} strokeDasharray={dash ? "4 3" : undefined} />
        <text x={x(v) + (l ? -6 : 6)} y={15} fontSize={17} textAnchor={l ? "end" : "start"} fill="var(--text-primary)">{text} {nl(v, 1)}</text>
      </g>
    );
  };
  return (
    <svg viewBox={`0 0 ${w} 122`} className="block w-full" role="img" aria-label={`Verdeling van ${d.n} basisspelers. Deze speler scoort ${nl(now, 1)}${pct != null ? `, beter dan ${pct}%` : ""}.`}>
      {d.counts.map((c, i) => {
        const a = x(d.from + i * d.step) + 1, b = x(d.from + (i + 1) * d.step) - 1, top = (c / max) * (h - 18);
        return c > 0 && (
          <path key={i} d={`M${a} ${base}V${base - top + 3}q0-3 3-3H${b - 3}q3 0 3 3V${base}z`} fill="rgb(91 80 230 / 0.28)">
            <title>{`${nl(d.from + i * d.step, 1)} tot ${nl(d.from + (i + 1) * d.step, 1)}: ${c} basisspelers`}</title>
          </path>
        );
      })}
      <line x1={8} x2={w - 8} y1={base} y2={base} stroke="var(--border)" />
      {Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i).map((v) => <text key={v} x={x(v)} y={117} fontSize={16} textAnchor="middle" fill="var(--text-muted)">{v}</text>)}
      {later != null && mark(later, "over 3 jr", later < now, true)}
      {mark(now, "nu", later == null || later >= now)}
    </svg>
  );
}

// ---------------------------------------------------------------- ability

/** CA nu, de verwachting over drie jaar en PA als plafond, op de schaal van FM (0 tot 200). */
export function Ability({ ca, expected, ceiling, pa }: { ca: number | null; expected: number | null; ceiling: number | null; pa: number | null }) {
  if (ca == null || pa == null) return null;
  const p = (v: number) => `${(v / 200) * 100}%`;
  const items: [string, number | null, React.CSSProperties][] = [
    ["Nu (CA)", ca, { background: "var(--series-1)" }],
    ["Over 3 jaar", expected, { background: "var(--text-primary)" }],
    ["Stopt nu bij", ceiling != null && ceiling < pa ? Math.max(ca, ceiling) : null, { background: "var(--series-4)" }],
    ["Maximum (PA)", pa, { background: "rgb(91 80 230 / 0.25)" }],
  ];
  return (
    <div>
      <div className="relative h-3 rounded-full bg-[var(--track)]" role="img" aria-label={`CA ${ca}, verwacht ${expected ?? "onbekend"}, PA ${pa}, van maximaal 200`}>
        <span className="absolute inset-y-0 left-0 rounded-full bg-[rgb(91_80_230/0.25)]" style={{ width: p(pa) }} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--series-1)]" style={{ width: p(ca) }} />
        {ceiling != null && ceiling < pa && <span className="absolute inset-y-0 w-[2px] bg-[var(--series-4)]" style={{ left: `calc(${p(Math.max(ca, ceiling))} - 1px)` }} />}
        {expected != null && <span className="absolute -inset-y-1 w-[3px] rounded-full bg-[var(--text-primary)]" style={{ left: `calc(${p(expected)} - 1.5px)` }} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)]">
        {items.map(([l, v, style]) => v != null && <span key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={style} />{l} <strong className="tabular text-[var(--text-primary)]">{v}</strong></span>)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- selectie op leeftijd

export type MapPoint = { uid: number; name: string; age: number; score: number; role: string; starter: boolean };

/** Elke speler op leeftijd en score: zie in één blik of je elf jong of oud is en wie eraan komt. */
export function SquadMap({ points }: { points: MapPoint[] }) {
  const [on, setOn] = useState<MapPoint | null>(null);
  const w = 520, h = 300, l = 34, r = 14, t = 14, b = 30;
  const ages = points.map((p) => p.age), scores = points.map((p) => p.score);
  const a0 = Math.min(...ages) - 1, a1 = Math.max(32, ...ages) + 1;
  const s0 = Math.floor(Math.min(...scores)), s1 = Math.ceil(Math.max(...scores));
  const x = (v: number) => l + ((v - a0) / (a1 - a0)) * (w - l - r);
  const y = (v: number) => h - b - ((v - s0) / (s1 - s0)) * (h - t - b);
  const ticks = Array.from({ length: s1 - s0 + 1 }, (_, i) => s0 + i);
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" aria-label="Spelers op leeftijd en score" onMouseLeave={() => setOn(null)}>
        <rect x={x(31)} y={t} width={w - r - x(31)} height={h - t - b} fill="rgb(204 44 71 / 0.06)" />
        <text x={x(31) + 6} y={t + 13} fontSize={11} fill="var(--text-muted)">31+</text>
        {ticks.map((v) => <g key={v}><line x1={l} x2={w - r} y1={y(v)} y2={y(v)} stroke="var(--grid)" /><text x={l - 8} y={y(v) + 4} fontSize={11} textAnchor="end" fill="var(--text-muted)">{v}</text></g>)}
        {Array.from({ length: a1 - a0 + 1 }, (_, i) => a0 + i).filter((v) => v % 3 === 0).map((v) => <text key={v} x={x(v)} y={h - 10} fontSize={11} textAnchor="middle" fill="var(--text-muted)">{v} jr</text>)}
        {[...points].sort((p, q) => Number(p.starter) - Number(q.starter)).map((p) => (
          <Link key={p.uid} href={`/speler/${p.uid}`} aria-label={`${p.name}, ${p.age} jaar, ${nl(p.score, 1)}`} onMouseEnter={() => setOn(p)} onFocus={() => setOn(p)}>
            <circle cx={x(p.age)} cy={y(p.score)} r={13} fill="transparent" />
            <circle cx={x(p.age)} cy={y(p.score)} r={on?.uid === p.uid ? 8 : 6} fill={p.starter ? "var(--series-1)" : "#a3a7bf"} stroke="var(--surface-1)" strokeWidth={2} />
          </Link>
        ))}
      </svg>
      <figcaption className="mt-1 flex min-h-5 flex-wrap items-center gap-x-4 text-xs text-[var(--text-secondary)]">
        {on ? <span><strong className="text-[var(--text-primary)]">{on.name}</strong> · {on.age} jaar · {on.role} {nl(on.score, 1)}</span> : (
          <>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[var(--series-1)]" />Beste elf</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#a3a7bf]" />Rest</span>
            <span className="text-[var(--text-muted)]">Wijs een punt aan voor de naam</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
