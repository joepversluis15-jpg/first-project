import { nl } from "@/lib/format";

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

/** Percentiel tegenover basisspelers in de competitie: groen bovenin, rood onderin. */
export function Pct({ value }: { value: number | null }) {
  if (value == null) return <span className="text-[var(--text-muted)]">–</span>;
  return <span className="tabular font-medium" style={{ color: pctColor(value) }}>{value}e</span>;
}

export function Score({ value }: { value: number | null | undefined }) {
  return <span className="tabular font-medium">{value == null || Number.isNaN(value) ? "–" : nl(value, 1)}</span>;
}

/** Attribuutwaarde 1-20 met kleur zoals in FM. */
export function Attr({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="text-[var(--text-muted)]">–</span>;
  const color = v >= 16 ? "var(--good)" : v >= 13 ? "var(--text-primary)" : v >= 10 ? "var(--text-secondary)" : "var(--critical)";
  return <span className="tabular" style={{ color }}>{v}</span>;
}

// De opmaak van cellen staat in globals.css (.dt); deze blijven bestaan voor extra klassen per cel.
export const th = "";
export const td = "";

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="dt">{children}</table>
    </div>
  );
}
