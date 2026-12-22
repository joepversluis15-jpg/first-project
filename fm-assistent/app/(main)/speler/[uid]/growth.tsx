"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type GrowthPoint = { t: number; score?: number; expected?: number };

const axis = { stroke: "var(--grid)", tick: { fill: "var(--text-muted)", fontSize: 11 }, tickLine: false, axisLine: { stroke: "var(--grid)" } } as const;
const nl = (x: number) => x.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const date = (t: number) => new Date(t).toLocaleDateString("nl-NL", { month: "short", year: "numeric", timeZone: "UTC" });

/** Gemeten score (lijn) en verwachting over drie jaar (streeplijn). Eén kleur: het is dezelfde speler. */
export function Growth({ points }: { points: GrowthPoint[] }) {
  const ys = points.flatMap((p) => [p.score, p.expected]).filter((x): x is number => x != null);
  const lo = Math.max(1, Math.floor(Math.min(...ys) - 0.5)), hi = Math.min(20, Math.ceil(Math.max(...ys) + 0.5));
  const line = { type: "linear", stroke: "var(--series-1)", strokeWidth: 2, isAnimationActive: false, connectNulls: true } as const;
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={points} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis {...axis} type="number" dataKey="t" domain={["dataMin", "dataMax"]} ticks={[points[0].t, points.at(-1)!.t]} tickFormatter={date} />
        <YAxis {...axis} domain={[lo, hi]} ticks={Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)} width={30} />
        <Tooltip
          cursor={{ stroke: "var(--grid)" }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as GrowthPoint | undefined) : undefined;
            if (!p) return null;
            return (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs">
                {date(p.t)}: <strong>{nl((p.score ?? p.expected)!)}</strong>{p.score == null && " verwacht"}
              </div>
            );
          }}
        />
        <Line {...line} dataKey="score" dot={{ r: 4, fill: "var(--series-1)" }} />
        <Line {...line} dataKey="expected" strokeDasharray="5 4" dot={{ r: 4, fill: "var(--surface-1)", strokeDasharray: "0" }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
