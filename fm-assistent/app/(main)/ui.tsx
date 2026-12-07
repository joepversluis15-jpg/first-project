import { nl } from "@/lib/format";

export function Card({ title, sub, children, className = "" }: { title?: string; sub?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 ${className}`}>
      {title && <h2 className="text-sm font-medium">{title}</h2>}
      {sub && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>}
      <div className={title || sub ? "mt-3" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <div className="text-xs text-[var(--text-secondary)]">{label}</div>
      <div className="tabular mt-1 text-2xl font-semibold">{value}</div>
      {note && <div className="mt-0.5 text-xs text-[var(--text-muted)]">{note}</div>}
    </div>
  );
}

/** Percentiel tegenover basisspelers in de competitie: groen bovenin, rood onderin. */
export function Pct({ value }: { value: number | null }) {
  if (value == null) return <span className="text-[var(--text-muted)]">–</span>;
  const color = value >= 75 ? "var(--good)" : value <= 25 ? "var(--critical)" : "var(--text-secondary)";
  return <span className="tabular font-medium" style={{ color }}>{value}e</span>;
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

export const th = "px-2 py-2 text-left text-xs font-medium text-[var(--text-muted)] whitespace-nowrap";
export const td = "px-2 py-1.5 whitespace-nowrap";

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full border-collapse text-sm [&_tbody_tr]:border-t [&_tbody_tr]:border-[var(--border)]">{children}</table>
    </div>
  );
}
