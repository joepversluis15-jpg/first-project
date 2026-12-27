import { nl, signed } from "@/lib/format";
import { attrLabel } from "@/lib/attributes";
import type { Reason } from "@/lib/scoring";
import type { Growth } from "@/lib/potential";

const ICONS = {
  team: "M3 4.5h18v15H3zM12 4.5v15M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6",
  selectie: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.4-3.6 3-5.5 6.5-5.5s6.100 1.900 6.500 5.500M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.900c2 .7 3.200 2.500 3.500 5.100",
  zoek: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13M15.500 15.500 21 21",
  beker: "M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500c0 3 1.200 4.700 3.800 5M17 5.500h3.500c0 3-1.200 4.700-3.800 5M12 14v3.500M8 20.500h8M9.500 17.500h5v3h-5z",
  groei: "M3.500 17 9.500 11l4 4 7-7.500M15.500 7.500h5v5",
  ster: "m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z",
  schild: "M12 3.500 19.500 6v5.500c0 4.500-3 7.500-7.500 9-4.500-1.500-7.500-4.500-7.500-9V6z",
  geld: "M3.5 7h17v11h-17zM12 9.8a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4M6.500 12.500h.1M17.500 12.500h.1",
  let: "M12 4 21.500 20h-19zM12 10v4.500M12 17.200v.1",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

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
      <div className="px-4 py-2.5">
        {sub && <p className="mb-2 text-xs text-[var(--text-muted)]">{sub}</p>}
        {children}
      </div>
    </section>
  );
}

/** Kerncijfers als een rij kaarten. */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode; icon?: IconName }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
      {items.map((s) => (
        <div key={s.label} className="card flex min-w-0 items-center gap-3 px-3 py-2">
          {s.icon && <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[var(--tint)] text-[var(--accent)]"><Icon name={s.icon} /></span>}
          <div className="min-w-0 flex-1">
          <div className="eyebrow truncate">{s.label}</div>
          <div className="flex items-baseline gap-2">
            <div className="display tabular shrink-0 text-[21px] font-semibold leading-tight">{s.value}</div>
            {s.note && <div className="min-w-0 truncate text-xs text-[var(--text-muted)]" title={typeof s.note === "string" ? s.note : undefined}>{s.note}</div>}
          </div>
          </div>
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
      className={`display tabular text-[1.05em] leading-none font-semibold ${big ? "text-2xl" : ""} ${strong ? "pill" : ""}`}
      style={pct === undefined ? undefined : { color: pctColor(pct), background: strong ? `color-mix(in srgb, ${pctColor(pct)} 14%, transparent)` : undefined }}
      title={pct != null ? `Beter dan ${pct}% van de basisspelers op deze positie in je competitie` : undefined}
    >
      {value == null || Number.isNaN(value) ? "–" : nl(value, 1)}
    </span>
  );
}

/** Score in een ring. De ring vult zich met het deel van de basisspelers in je competitie dat hij achter zich laat. */
export function Ring({ value, pct, label, hint, small }: { value: number | null | undefined; pct: number | null | undefined; label: string; hint?: string; small?: boolean }) {
  const known = value != null && !Number.isNaN(value);
  const color = pct == null ? "var(--text-muted)" : pct >= 75 ? "var(--good)" : pct <= 25 ? "var(--critical)" : "var(--accent)";
  return (
    <div className={`flex ${small ? "w-[3.4rem]" : "w-[4.5rem]"} flex-col items-center gap-1`} title={known ? (pct != null ? `Beter dan ${pct}% van de basisspelers op deze positie in je competitie` : undefined) : hint}>
      <dt className="order-2 whitespace-nowrap text-[11px] text-[var(--text-muted)]">{label}</dt>
      <dd className={`relative grid place-items-center ${small ? "size-11" : "size-16"}`}>
        <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden="true">
          <circle cx="32" cy="32" r="28" fill="none" stroke="var(--track)" strokeWidth="5" strokeDasharray={known ? undefined : "3 5"} />
          {known && pct != null && pct > 0 && (
            <circle cx="32" cy="32" r="28" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} />
          )}
        </svg>
        <span className={`display tabular font-semibold ${small ? "text-[14px]" : "text-[19px]"} ${known ? "" : "text-[var(--text-muted)]"}`}>{known ? nl(value, 1) : "?"}</span>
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
            <span className="display tabular text-right text-[13px] font-semibold leading-none">{nl(r.value, Number.isInteger(r.value) ? 0 : 1)}</span>
            {/* Vanaf het midden: rechts beter dan de gemiddelde basisspeler, links slechter. Vol is 2 doelpunten per seizoen. */}
            <span className="relative h-2 rounded-full bg-[var(--track)]">
              <span className="absolute -inset-y-0.5 left-1/2 w-px bg-[var(--track-line)]" />
              <span className="absolute inset-y-0 rounded-full" style={{ background: good ? "var(--good)" : "var(--critical)", width: `${Math.min(1, Math.abs(r.goals) / 2) * 50}%`, [good ? "left" : "right"]: "50%" }} />
            </span>
            <span className="tabular text-right font-medium" style={{ color: good ? "var(--good)" : "var(--critical)" }}>{signed(r.goals)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Eén regel met de kern; de rest zie je na een klik. */
export function Fold({ title, brief, tone, open, onToggle, children }: { title: string; brief: string; tone?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="border-t border-[var(--border)]">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-[var(--hover)]">
        <span className="shrink-0 font-semibold">{title}</span>
        <span className="ml-auto truncate text-[var(--text-secondary)]" style={{ color: tone }}>{brief}</span>
        <svg viewBox="0 0 12 12" className={`size-3 shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="px-3 pb-2.5 pt-0.5">{children}</div>}
    </div>
  );
}

/** Schuiflijn in het klein: vol is hoe goed hij nu is, licht is wat er nog bij kan. Oranje als hij vastzit. Schaal van FM, 0 tot 200. */
export function GrowthBar({ g, className = "" }: { g: Growth; className?: string }) {
  const p = (v: number) => `${(Math.min(200, v) / 200) * 100}%`;
  const color = g.state === "vast" ? "var(--series-4)" : "var(--series-1)";
  return (
    <span className={`relative block h-1.5 rounded-full bg-[var(--track)] ${className}`} role="img" aria-label={`Nu ${g.ca}, maximum ${g.pa}`} title={`Nu ${g.ca}, maximum ${g.pa}. ${g.text}`}>
      <span className="absolute inset-y-0 left-0 rounded-full opacity-40" style={{ width: p(g.pa), background: color }} />
      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: p(g.ca), background: color }} />
    </span>
  );
}

const GROWTH_TONE: Record<Growth["state"], string> = { vast: "var(--series-4)", groeit: "var(--good)", nauwelijks: "var(--text-muted)", klaar: "var(--text-muted)" };
/** Groeit hij nog, en hoeveel? "zit vast" valt op als een nieuw contract kan helpen. */
export function GrowthTag({ g }: { g: Growth }) {
  return (
    <span className={`tabular whitespace-nowrap text-xs font-medium ${g.contract ? "rounded-full px-1.5 py-0.5" : ""}`} title={g.text}
      style={{ color: g.state === "vast" && !g.contract ? "var(--text-muted)" : GROWTH_TONE[g.state], background: g.contract ? "color-mix(in srgb, var(--series-4) 15%, transparent)" : undefined }}>
      {g.tag}
    </span>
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
