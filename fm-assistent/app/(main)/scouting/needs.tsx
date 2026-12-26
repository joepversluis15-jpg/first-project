import { nl } from "@/lib/format";
import { level, type Mode } from "@/lib/replace";
import { pctColor } from "../ui";
import { NEED_COLOR, last, month, type Need, type RoleSpot } from "./types";

/** Je elf op volgorde van wie je als eerste moet vervangen. Een klik filtert de kandidaten op die rol. */
export function Needs({ needs, mode, role, counts, onRole }: { needs: Need[]; mode: Mode; role: string; counts: Record<string, number>; onRole: (key: string) => void }) {
  // Mis je nergens iets, dan staat de zwakste plek tegenover je competitie bovenaan.
  const pct = (x: Need) => (mode === "later" ? x.later : x.now)?.pct ?? 0;
  const list = [...needs].sort((x, y) => y.goals[mode] - x.goals[mode] || pct(x) - pct(y));
  return (
    <section className="card px-1.5 pb-1.5 pt-2" aria-label="Wie eerst vervangen">
      <div className="flex items-baseline gap-2 px-1.5 pb-1">
        <h2 className="text-sm font-semibold">Eerst vervangen</h2>
        <span className="ml-auto text-[11px] text-[var(--text-muted)]" title="Doelsaldo per seizoen dat je mist tegenover de beste 25% van je competitie op die plek">mist doelsaldo</span>
      </div>
      <button type="button" aria-pressed={!role} onClick={() => onRole("")} className={`w-full rounded-lg px-1.5 py-1 text-left text-xs ${role ? "text-[var(--accent)] hover:bg-[var(--hover)]" : "bg-[var(--tint)] font-semibold"}`}>Alle posities</button>
      <ol>
        {list.map((x, i) => {
          const on = role === x.role, miss = x.goals[mode];
          // Over drie jaar kan er iemand anders staan: een huurling is weg, of je eigen talent is beter.
          const next = x.later && x.later.uid !== x.now?.uid ? x.later : null;
          const who = mode === "later" ? x.later : x.now;
          const reason = mode === "later" && x.later ? level(x.later.pct) : x.why;
          const note = !next ? reason.text : mode === "later" ? `${reason.text}, nu ${x.now ? last(x.now.name) : "niemand"}` : `${x.why.loan ? "huurling" : reason.text}, later ${last(next.name)}`;
          return (
            <li key={x.n}>
              <button type="button" aria-pressed={on} title={`${x.title}. ${x.now?.name ?? "Niemand"}: ${x.why.text}${x.now ? " (tegenover de basisspelers op die plek in je competitie)" : ""}.${next ? ` Over 3 jaar staat ${next.name} hier.` : ""} ${counts[x.role] ?? 0} kandidaten.`} onClick={() => onRole(on ? "" : x.role)} className={`w-full rounded-lg px-1.5 py-1 text-left ${on ? "bg-[var(--tint)]" : "hover:bg-[var(--hover)]"}`}>
                <span className="flex items-baseline gap-1.5 text-[13px]">
                  <span className="tabular w-3.5 shrink-0 text-right text-[11px] text-[var(--text-muted)]">{i + 1}</span>
                  <span className="truncate"><span className="font-medium">{who ? last(who.name) : "niemand"}</span> <span className="text-xs text-[var(--text-muted)]">{x.label}</span></span>
                  <span className="tabular ml-auto shrink-0 text-xs font-semibold">
                    <span style={{ color: pctColor(x.now?.pct) }}>{x.now ? nl(x.now.score, 1) : "–"}</span>
                    <span className="font-normal text-[var(--text-muted)]"> → </span>
                    <span style={{ color: pctColor(x.later?.pct) }}>{x.later ? nl(x.later.score, 1) : "–"}</span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 pl-5 text-[11px]">
                  <span className="size-1.5 shrink-0 rounded-full" style={{ background: NEED_COLOR[reason.tone] }} />
                  <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">{note}</span>
                  <span className="tabular w-5 shrink-0 text-right font-semibold">{miss < 0.05 ? "0" : nl(miss, 1)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Boven de kandidaten op één rol: wie ze moeten verslaan, en waar je in FM op zoekt. */
export function RoleHead({ spot, needs }: { spot: RoleSpot; needs: Need[] }) {
  const mine = needs.filter((x) => x.role === spot.key && x.now?.uid === spot.starter?.uid)[0];
  const fact = (label: string, name: string, score: number | null, pct: number | null) => (
    <div className="min-w-0"><dt className="text-[11px] text-[var(--text-muted)]">{label}</dt><dd className="truncate"><span className="font-medium">{name}</span> <strong className="tabular" style={{ color: pctColor(pct) }}>{score != null ? nl(score, 1) : ""}</strong></dd></div>
  );
  return (
    <section className="card px-3 py-2 text-xs">
      <div className="flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{spot.label}</h2><span className="text-[var(--text-muted)]">{spot.title}</span>
        {mine?.now && <span className="ml-auto truncate text-[var(--text-secondary)]">{[mine.age && `${mine.age} jaar`, mine.contractEnd && `contract tot ${month(mine.contractEnd)}`, mine.why.text].filter(Boolean).join(" · ")}</span>}
      </div>
      <dl className="mt-1 grid grid-cols-3 gap-3">
        {fact("Te verslaan nu", spot.starter?.name ?? "niemand", spot.starter?.now ?? null, spot.starter?.pct ?? null)}
        {fact("Te verslaan over 3 jaar", spot.later?.name ?? "niemand", spot.later?.score ?? null, spot.later?.pct ?? null)}
        {fact("Beste 25% van je competitie", "vanaf", spot.top, 75)}
      </dl>
      {spot.seek.length > 0 && <p className="mt-1.5 flex flex-wrap items-center gap-1.5"><span className="text-[var(--text-muted)]">Filter in FM op minimaal</span>{spot.seek.map((x) => <span key={x.label} className="rounded-md bg-[var(--tint)] px-1.5 py-0.5">{x.label} <strong className="tabular">{x.norm}</strong></span>)}</p>}
    </section>
  );
}
