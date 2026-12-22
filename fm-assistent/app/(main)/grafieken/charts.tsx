"use client";

import { useRouter } from "next/navigation";
import {
  CartesianGrid, ErrorBar, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
  type TooltipContentProps,
} from "recharts";
import type { Group } from "@/lib/scoring";
import type { Point, WagePoint } from "@/lib/charts";

// Eigen spelers: oranje rondje. Gescout: blauwe ruit. Vorm en kleur samen, zodat kleur niet het enige verschil is.
const OWN = "var(--series-2)";
const SCOUT = "var(--series-1)";

const axis = {
  stroke: "var(--grid)",
  tick: { fill: "var(--text-muted)", fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: "var(--grid)" },
} as const;

const nl = (x: number, d = 1) => x.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = (x: number) =>
  x >= 1000 ? `£${(x / 1000).toLocaleString("nl-NL", { maximumFractionDigits: x >= 10000 ? 0 : 1 })}k` : `£${Math.round(x)}`;

type Plotted = Point & { y: number; err: [number, number]; wage?: number };

function Tip({ active, payload, groupLabel, unit }: TooltipContentProps & { groupLabel: Record<Group, string>; unit: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Plotted;
  const value = p.lo === p.hi ? nl(p.x, unit ? 0 : 1) : `${nl(p.x, 1)} (${nl(p.lo, unit ? 0 : 1)}–${nl(p.hi, unit ? 0 : 1)})`;
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs shadow-sm">
      <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
        <Mark own={p.own} />{p.name}
      </div>
      <div className="text-[var(--text-secondary)]">{p.club ?? "–"} · {p.own ? "eigen speler" : "gescout"}</div>
      <div className="mt-1 text-[var(--text-secondary)]">
        {groupLabel[p.group]}: <span className="tabular text-[var(--text-primary)]">{value}{unit}</span>
      </div>
      {p.wage != null && <div className="text-[var(--text-secondary)]">Salaris: <span className="tabular text-[var(--text-primary)]">{money(p.wage)} p/w</span></div>}
      <div className="mt-1 text-[var(--text-muted)]">Klik voor het verloop</div>
    </div>
  );
}

function Mark({ own }: { own: boolean }) {
  return own
    ? <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: OWN }} />
    : <span className="inline-block h-2.5 w-2.5" style={{ background: SCOUT, transform: "rotate(45deg) scale(0.8)" }} />;
}

export function Legend({ medianLabel }: { medianLabel?: string }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
      <span className="flex items-center gap-1.5"><Mark own />Jouw selectie (exact)</span>
      <span className="flex items-center gap-1.5"><Mark own={false} />Gescout (lijn = bereik van de scout)</span>
      {medianLabel && <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-0 border-l-2 border-dashed border-[var(--text-muted)]" />{medianLabel}</span>}
    </div>
  );
}

// Kleine vaste spreiding binnen een rij, zodat gelijke waarden niet precies op elkaar vallen.
const jitter = (uid: number) => (((uid * 2654435761) >>> 0) % 7 - 3) * 0.035;

function usePlotClick() {
  const router = useRouter();
  return (d: unknown) => {
    const uid = (d as { payload?: Plotted } | undefined)?.payload?.uid;
    if (uid != null) router.push(`/speler/${uid}`);
  };
}

/** Eén rij per positiegroep: eigen spelers iets boven het midden, gescoute iets eronder. */
export function StripChart({
  points, groups, groupLabel, unit = "", medians, xLabel,
}: {
  points: Point[]; groups: Group[]; groupLabel: Record<Group, string>; unit?: string;
  medians?: Partial<Record<Group, number | null>>; xLabel: string;
}) {
  const onClick = usePlotClick();
  const row = new Map(groups.map((g, i) => [g, groups.length - 1 - i]));
  const plot = (own: boolean): Plotted[] =>
    points.filter((p) => p.own === own && row.has(p.group)).map((p) => ({
      ...p, y: row.get(p.group)! + (own ? 0.16 : -0.16) + jitter(p.uid), err: [p.x - p.lo, p.hi - p.x],
    }));
  const xs = points.flatMap((p) => [p.lo, p.hi]).concat(Object.values(medians ?? {}).filter((m): m is number => m != null));
  // As op gelijke hele stappen (1, 2 of 5), met de randen op een stap.
  const span = Math.max(...xs) - Math.min(...xs);
  const step = span > 20 ? 5 : span > 8 ? 2 : 1;
  const lo = Math.floor((Math.min(...xs) - 0.5) / step) * step;
  const hi = Math.ceil((Math.max(...xs) + 0.5) / step) * step;
  const ticks = Array.from({ length: (hi - lo) / step + 1 }, (_, i) => lo + i * step);

  return (
    <ResponsiveContainer width="100%" height={groups.length * 46 + 44}>
      <ScatterChart margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--grid)" />
        <XAxis {...axis} type="number" dataKey="x" domain={[lo, hi]} ticks={ticks} allowDecimals={false}
          label={{ value: xLabel, position: "insideBottom", offset: -10, fill: "var(--text-muted)", fontSize: 11 }} />
        <YAxis {...axis} type="number" dataKey="y" domain={[-0.5, groups.length - 0.5]} ticks={groups.map((_, i) => i)}
          tickFormatter={(i: number) => groups[groups.length - 1 - i] ?? ""} width={44} />
        {groups.map((g) => {
          const m = medians?.[g];
          const y = row.get(g)!;
          return m == null ? null : (
            <ReferenceLine key={g} segment={[{ x: m, y: y - 0.38 }, { x: m, y: y + 0.38 }]} stroke="var(--text-muted)" strokeDasharray="3 3" strokeWidth={2} ifOverflow="extendDomain" />
          );
        })}
        <Tooltip cursor={false} content={(p) => <Tip {...p} groupLabel={groupLabel} unit={unit} />} />
        <Scatter isAnimationActive={false} name="Gescout" data={plot(false)} fill={SCOUT} shape="diamond" stroke="var(--surface-1)" strokeWidth={2} onClick={onClick} cursor="pointer">
          <ErrorBar isAnimationActive={false} dataKey="err" direction="x" stroke={SCOUT} strokeWidth={2} width={0} />
        </Scatter>
        <Scatter isAnimationActive={false} name="Eigen" data={plot(true)} fill={OWN} shape="circle" stroke="var(--surface-1)" strokeWidth={2} onClick={onClick} cursor="pointer" />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

/** Score op één positie tegenover salaris (logaritmische as), met trendlijn als die er is. */
export function WageChart({
  points, trend, groupLabel,
}: {
  points: WagePoint[]; trend: { a: number; b: number } | null; groupLabel: Record<Group, string>;
}) {
  const onClick = usePlotClick();
  const plot = (own: boolean): Plotted[] =>
    points.filter((p) => p.own === own).map((p) => ({ ...p, y: p.x, err: [p.x - p.lo, p.hi - p.x] }));
  const wages = points.map((p) => p.wage);
  const wMin = Math.min(...wages);
  const wMax = Math.max(...wages);
  const ys = points.flatMap((p) => [p.lo, p.hi]);
  const at = (w: number) => (trend ? trend.a + trend.b * Math.log10(w) : 0);
  // Salarismarkeringen in een 1-2-5-reeks (£500, £1k, £2k, £5k …) binnen het bereik.
  const xDomain: [number, number] = [wMin / 1.3, wMax * 1.3];
  const xTicks: number[] = [];
  for (let e = Math.floor(Math.log10(xDomain[0])); e <= Math.ceil(Math.log10(xDomain[1])); e++) {
    for (const m of [1, 2, 5]) {
      const t = m * 10 ** e;
      if (t >= xDomain[0] && t <= xDomain[1]) xTicks.push(t);
    }
  }
  const yLo = Math.floor(Math.min(...ys) - 0.5);
  const yHi = Math.ceil(Math.max(...ys) + 0.5);
  const yTicks = Array.from({ length: yHi - yLo + 1 }, (_, i) => yLo + i);

  return (
    <ResponsiveContainer width="100%" height={300}>
      <ScatterChart margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" />
        <XAxis {...axis} type="number" dataKey="wage" scale="log" domain={xDomain} ticks={xTicks} tickFormatter={money}
          label={{ value: "salaris per week (logaritmisch)", position: "insideBottom", offset: -10, fill: "var(--text-muted)", fontSize: 11 }} />
        <YAxis {...axis} type="number" dataKey="y" domain={[yLo, yHi]} ticks={yTicks} width={36} />
        {trend && (
          <ReferenceLine segment={[{ x: wMin, y: at(wMin) }, { x: wMax, y: at(wMax) }]} stroke="var(--text-muted)" strokeDasharray="4 4" strokeWidth={2} />
        )}
        <Tooltip cursor={false} content={(p) => <Tip {...p} groupLabel={groupLabel} unit="" />} />
        <Scatter isAnimationActive={false} name="Gescout" data={plot(false)} fill={SCOUT} shape="diamond" stroke="var(--surface-1)" strokeWidth={2} onClick={onClick} cursor="pointer">
          <ErrorBar isAnimationActive={false} dataKey="err" direction="y" stroke={SCOUT} strokeWidth={2} width={0} />
        </Scatter>
        <Scatter isAnimationActive={false} name="Eigen" data={plot(true)} fill={OWN} shape="circle" stroke="var(--surface-1)" strokeWidth={2} onClick={onClick} cursor="pointer" />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
