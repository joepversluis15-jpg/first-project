import { nl, signed } from "@/lib/format";
import { attrLabel } from "@/lib/attributes";
import type { Reason } from "@/lib/scoring";

export function Card({ title, sub, children, className = "", right }: {
  title?: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; className?: string; right?: React.ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {right}
        </div>
      )}
      {sub && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>}
      <div className={title || sub ? "mt-3" : ""}>{children}</div>
    </section>
  );
}

/** Kerncijfers als één compacte strook in plaats van losse grote tegels. */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <div className="grid grid-cols-2 divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] sm:grid-cols-4 sm:divide-x">
      {items.map((s) => (
        <div key={s.label} className="px-4 py-2.5">
          <div className="text-[11px] text-[var(--text-secondary)]">{s.label}</div>
          <div className="tabular text-xl font-semibold leading-tight">{s.value}</div>
          {s.note && <div className="truncate text-[11px] text-[var(--text-muted)]" title={typeof s.note === "string" ? s.note : undefined}>{s.note}</div>}
        </div>
      ))}
    </div>
  );
}

export const pctColor = (v: number | null | undefined) =>
  v == null ? "var(--text-muted)" : v >= 75 ? "var(--good)" : v <= 25 ? "var(--critical)" : "var(--text-secondary)";

/** Score met de kleur van zijn plek in de competitie: groen = top 25%, rood = onderste 25%. */
export function Score({ value, pct, big }: { value: number | null | undefined; pct?: number | null; big?: boolean }) {
  return (
    <span
      className={`tabular font-semibold ${big ? "text-2xl" : ""}`}
      style={pct === undefined ? undefined : { color: pctColor(pct) }}
      title={pct != null ? `Beter dan ${pct}% van de basisspelers op deze positie in je competitie` : undefined}
    >
      {value == null || Number.isNaN(value) ? "–" : nl(value, 1)}
    </span>
  );
}

/** Attribuutwaarde 1-20 met kleur zoals in FM. */
export function Attr({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="text-[var(--text-muted)]">–</span>;
  const color = v >= 16 ? "var(--good)" : v >= 13 ? "var(--text-primary)" : v >= 10 ? "var(--text-secondary)" : "var(--critical)";
  return <span className="tabular" style={{ color }}>{v}</span>;
}

/** Waarom deze score: de attributen die het meeste schelen met een gemiddelde basisspeler. */
export function Reasons({ reasons, max = 4 }: { reasons: Reason[]; max?: number }) {
  const shown = reasons.filter((r) => Math.abs(r.goals) >= 0.15).slice(0, max);
  if (!shown.length) return <p className="text-xs text-[var(--text-muted)]">Op alles rond het gemiddelde van de competitie.</p>;
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {shown.map((r) => (
        <li key={r.key} className="flex items-baseline gap-2">
          <span className="w-28 shrink-0">{attrLabel(r.key)}</span>
          <span className="tabular w-10 shrink-0 font-semibold">{nl(r.value, Number.isInteger(r.value) ? 0 : 1)}</span>
          <span className="tabular text-[var(--text-muted)]">gemiddeld {nl(r.norm, 1)}</span>
          <span className="tabular ml-auto font-medium" style={{ color: r.goals > 0 ? "var(--good)" : "var(--critical)" }}>{signed(r.goals)}</span>
        </li>
      ))}
    </ul>
  );
}

export const chip = (on: boolean) =>
  `rounded-md px-2.5 py-1 text-xs whitespace-nowrap ${on ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;

export const button = "rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1 text-xs hover:bg-[var(--surface-2)] disabled:opacity-60";

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="dt">{children}</table>
    </div>
  );
}
