"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { Point } from "@/lib/data";

type Series = { key: string; name: string; color: string; unit?: string };

const axisProps = {
  stroke: "var(--grid)",
  tick: { fill: "var(--text-muted)", fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: "var(--grid)" },
} as const;

function fmt(v: unknown, unit = ""): string {
  if (typeof v === "number") return `${v.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}${unit}`;
  if (Array.isArray(v)) return `${fmt(v[0])}–${fmt(v[1])}${unit}`;
  return "–";
}

function TooltipBox({ active, payload, label, series }: TooltipContentProps & { series: Series[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as Point;
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs shadow-sm">
      <div className="mb-1 font-medium text-[var(--text-primary)]">{label}</div>
      {series.map((s) => (
        <div key={s.key} className="flex items-center gap-2 text-[var(--text-secondary)]">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
          <span>{s.name}</span>
          <span className="tabular ml-auto pl-3 text-[var(--text-primary)]">{fmt(row[s.key], s.unit)}</span>
        </div>
      ))}
    </div>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

function Empty() {
  return (
    <div className="flex h-56 items-center justify-center text-sm text-[var(--text-muted)]">
      Geen data in deze periode
    </div>
  );
}

const chartMargin = { top: 8, right: 8, bottom: 0, left: -12 };

export function StackedBars({ data, series, unit }: { data: Point[]; series: Series[]; unit?: string }) {
  if (!data.length) return <Empty />;
  const s = series.map((x) => ({ ...x, unit }));
  return (
    <>
      <Legend series={s} />
      <ResponsiveContainer width="100%" height={224}>
        <BarChart data={data} margin={chartMargin} barCategoryGap={data.length > 40 ? 1 : "20%"}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...axisProps} minTickGap={24} />
          <YAxis {...axisProps} width={48} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={(p) => <TooltipBox {...p} series={[...s].reverse()} />} />
          {s.map((x, i) => (
            <Bar
              key={x.key}
              dataKey={x.key}
              stackId="a"
              fill={x.color}
              stroke="var(--surface-1)"
              strokeWidth={data.length > 60 ? 0 : 1}
              radius={i === s.length - 1 ? [3, 3, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

export function SimpleBars({ data, dataKey, name, unit }: { data: Point[]; dataKey: string; name: string; unit?: string }) {
  if (!data.length) return <Empty />;
  const s = [{ key: dataKey, name, color: "var(--series-1)", unit }];
  return (
    <ResponsiveContainer width="100%" height={224}>
      <BarChart data={data} margin={chartMargin} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" {...axisProps} minTickGap={24} />
        <YAxis {...axisProps} width={48} />
        <Tooltip cursor={{ fill: "var(--surface-2)" }} content={(p) => <TooltipBox {...p} series={s} />} />
        <Bar dataKey={dataKey} fill="var(--series-1)" radius={[3, 3, 0, 0]} maxBarSize={40} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendLine({
  data,
  dataKey,
  name,
  unit,
  band,
  bandName,
  domain,
}: {
  data: Point[];
  dataKey: string;
  name: string;
  unit?: string;
  band?: string;
  bandName?: string;
  domain?: [number | "auto", number | "auto"];
}) {
  if (!data.some((d) => typeof d[dataKey] === "number")) return <Empty />;
  const s: Series[] = [{ key: dataKey, name, color: "var(--series-1)", unit }];
  if (band) s.push({ key: band, name: bandName ?? "Bereik", color: "var(--band)", unit });
  return (
    <>
      {band && <Legend series={s} />}
      <ResponsiveContainer width="100%" height={224}>
        <ComposedChart data={data} margin={chartMargin}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...axisProps} minTickGap={24} />
          <YAxis {...axisProps} width={48} domain={domain ?? ["auto", "auto"]} />
          <Tooltip
            cursor={{ stroke: "var(--text-muted)", strokeWidth: 1 }}
            content={(p) => <TooltipBox {...p} series={s} />}
          />
          {band && (
            <Area dataKey={band} stroke="none" fill="var(--band)" fillOpacity={0.7} isAnimationActive={false} connectNulls />
          )}
          <Line
            dataKey={dataKey}
            stroke="var(--series-1)"
            strokeWidth={2}
            dot={data.length <= 31 ? { r: 2.5, fill: "var(--series-1)", strokeWidth: 0 } : false}
            activeDot={{ r: 4, stroke: "var(--surface-1)", strokeWidth: 2 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </>
  );
}

export function RangeBars({ data, dataKey, name, domain }: { data: Point[]; dataKey: string; name: string; domain?: [number, number] }) {
  if (!data.some((d) => d[dataKey] != null)) return <Empty />;
  const s = [{ key: dataKey, name, color: "var(--series-1)" }];
  return (
    <ResponsiveContainer width="100%" height={224}>
      <BarChart data={data} margin={chartMargin} barCategoryGap={data.length > 40 ? 1 : "30%"}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" {...axisProps} minTickGap={24} />
        <YAxis {...axisProps} width={48} domain={domain} />
        <Tooltip cursor={{ fill: "var(--surface-2)" }} content={(p) => <TooltipBox {...p} series={s} />} />
        <Bar dataKey={dataKey} fill="var(--series-1)" radius={3} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
