import { nl, signed } from "@/lib/format";
import { attrLabel } from "@/lib/attributes";
import type { Reason } from "@/lib/scoring";

export function Card({ title, sub, children, className = "", right }: {
  title?: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; className?: string; right?: React.ReactNode;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {right}
        </div>
      )}
      <div className="p-4">
        {sub && <p className="mb-3 text-xs text-[var(--text-muted)]">{sub}</p>}
        {children}
      </div>
    </section>
  );
}

/** Kerncijfers als een rij kaarten. */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
      {items.map((s) => (
        <div key={s.label} className="card min-w-0 px-4 py-3">
          <div className="eyebrow truncate">{s.label}</div>
          <div className="display tabular mt-0.5 text-[32px] font-semibold leading-none">{s.value}</div>
          {s.note && <div className="mt-1 truncate text-xs text-[var(--text-muted)]" title={typeof s.note === "string" ? s.note : undefined}>{s.note}</div>}
        </div>
      ))}
    </div>
  );
}

export const pctColor = (v: number | null | undefined) =>
  v == null ? "var(--text-muted)" : v >= 75 ? "var(--good)" : v <= 25 ? "var(--critical)" : "var(--text-secondary)";

/** Score met de kleur van zijn plek in de competitie: groen = top 25%, rood = onderste 25%. */
export function Score({ value, pct, big }: { value: number | null | undefined; pct?: number | null; big?: boolean }) {
  const strong = !big && pct != null && (pct >= 75 || pct <= 25);
  return (
    <span
      className={`display tabular text-[1.2em] leading-none font-semibold ${big ? "text-2xl" : ""} ${strong ? "pill" : ""}`}
      style={pct === undefined ? undefined : { color: pctColor(pct), background: strong ? `color-mix(in srgb, ${pctColor(pct)} 14%, transparent)` : undefined }}
      title={pct != null ? `Beter dan ${pct}% van de basisspelers op deze positie in je competitie` : undefined}
    >
      {value == null || Number.isNaN(value) ? "–" : nl(value, 1)}
    </span>
  );
}

/** Score in een ring. De ring vult zich met het deel van de basisspelers in je competitie dat hij achter zich laat. */
export function Ring({ value, pct, label, hint }: { value: number | null | undefined; pct: number | null | undefined; label: string; hint?: string }) {
  const known = value != null && !Number.isNaN(value);
  const color = pct == null ? "var(--text-muted)" : pct >= 75 ? "var(--good)" : pct <= 25 ? "var(--critical)" : "var(--accent)";
  return (
    <div className="flex w-[4.5rem] flex-col items-center gap-1" title={known ? (pct != null ? `Beter dan ${pct}% van de basisspelers op deze positie in je competitie` : undefined) : hint}>
      <dt className="order-2 whitespace-nowrap text-[11px] text-[var(--text-muted)]">{label}</dt>
      <dd className="relative grid size-16 place-items-center">
        <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden="true">
          <circle cx="32" cy="32" r="28" fill="none" stroke="rgb(255 255 255 / 0.09)" strokeWidth="5" strokeDasharray={known ? undefined : "3 5"} />
          {known && pct != null && pct > 0 && (
            <circle cx="32" cy="32" r="28" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
          )}
        </svg>
        <span className={`display tabular text-[22px] font-semibold ${known ? "" : "text-[var(--text-muted)]"}`}>{known ? nl(value, 1) : "?"}</span>
      </dd>
    </div>
  );
}

/** Tekst die wisselt zonder dat de knop van maat verandert. */
export function Swap({ on, a, b }: { on: boolean; a: React.ReactNode; b: React.ReactNode }) {
  return (
    <span className="swap">
      <span data-off={on ? "" : undefined}>{a}</span>
      <span data-off={on ? undefined : ""}>{b}</span>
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
    <ul className="flex flex-col gap-1 text-xs">
      {shown.map((r) => {
        const good = r.goals > 0;
        return (
          <li key={r.key} className="grid grid-cols-[6.5rem_1.75rem_1fr_2.25rem] items-center gap-2" title={`Gemiddelde basisspeler: ${nl(r.norm, 1)}. Verschil in doelsaldo per seizoen: ${signed(r.goals)}`}>
            <span className="truncate">{attrLabel(r.key)}</span>
            <span className="display tabular text-right text-[15px] font-semibold leading-none">{nl(r.value, Number.isInteger(r.value) ? 0 : 1)}</span>
            {/* Vanaf het midden: rechts beter dan de gemiddelde basisspeler, links slechter. Vol is 2 doelpunten per seizoen. */}
            <span className="relative h-2 rounded-full bg-white/[0.06]">
              <span className="absolute -inset-y-0.5 left-1/2 w-px bg-white/30" />
              <span className="absolute inset-y-0 rounded-full" style={{ background: good ? "var(--good)" : "var(--critical)", width: `${Math.min(1, Math.abs(r.goals) / 2) * 50}%`, [good ? "left" : "right"]: "50%" }} />
            </span>
            <span className="tabular text-right font-medium" style={{ color: good ? "var(--good)" : "var(--critical)" }}>{signed(r.goals)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export const chip = (on: boolean) => `chip ${on ? "chip-on" : ""}`;

export const button = "btn";

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="dt">{children}</table>
    </div>
  );
}
