import { nl, signed } from "@/lib/format";
import { Score, pctColor } from "../ui";
import { TONE, last, type CardData, type RoleSpot } from "./types";

const SHOW = 3;

/** Per rol jouw basisspeler met de beste kandidaten eronder. Lege rollen blijven staan: daar moet je nog scouten. */
export function Board({ roles, cards, selected, onPick, onMore, all }: {
  roles: RoleSpot[]; cards: CardData[]; selected: { id: string; role: string } | null; onPick: (id: string, role: string) => void; onMore: (role: string) => void; all: boolean;
}) {
  return (
    <div className={all ? "" : "grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2.5"}>
      {roles.map((role) => {
        const list = cards.flatMap((c) => { const r = c.ratings.find((x) => x.key === role.key); return r ? [{ c, r }] : []; }).sort((x, y) => y.r.verdict.diff - x.r.verdict.diff);
        const shown = all ? list : list.slice(0, SHOW);
        const s = role.starter;
        return (
          <section key={role.key} className="card px-2.5 pb-2.5 pt-2">
            <div className="flex items-baseline gap-2 px-1">
              <h2 className="truncate text-sm font-semibold" title={role.title}>{role.label}</h2>
              <span className="truncate text-xs text-[var(--text-muted)]">{role.title}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 rounded-lg bg-[var(--surface-2)] px-2 py-1 text-xs">
              <span className="text-[var(--text-muted)]">Nu</span>
              <span className="truncate font-medium">{s ? s.name : "niemand"}</span>
              <span className="ml-auto font-semibold tabular" style={{ color: pctColor(s?.pct) }}>{s?.now != null ? nl(s.now, 1) : "–"}</span>
            </div>
            {(all || !list.length) && role.seek.length > 0 && (
              <dl className="mt-1.5 px-1 text-xs">
                <dt className="text-[var(--text-muted)]">Zoek in FM op, met minimaal het gemiddelde van je competitie:</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">{role.seek.map((x) => <span key={x.label} className="rounded-md bg-[var(--tint)] px-1.5 py-0.5">{x.label} <strong className="tabular">{x.norm}</strong></span>)}</dd>
              </dl>
            )}
            <ul className={all ? "mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-1.5" : "mt-1.5 flex flex-col gap-1"}>
              {shown.map(({ c, r }) => {
                const on = selected?.id === c.id && selected.role === role.key;
                return (
                  <li key={c.id}>
                    <button type="button" aria-pressed={on} onClick={() => onPick(c.id, role.key)} className={`tile tile-link w-full px-2 py-1 text-left ${on ? "!border-[var(--accent)] !bg-[var(--tint)]" : ""}`}>
                      <span className="flex items-baseline gap-2 text-[13px]">
                        <span className="truncate font-medium">{c.shortlist && <span className="text-[var(--series-4)]">★ </span>}{last(c.name)}</span>
                        <span className="ml-auto shrink-0 font-semibold tabular" style={{ color: TONE[r.verdict.tone] }}>{r.starter ? signed(r.verdict.diff) : "vult gat"}</span>
                      </span>
                      <span className="flex items-baseline gap-2 text-xs text-[var(--text-muted)]">
                        <span className="truncate">{[c.age && `${c.age} jr`, c.price ?? "prijs onbekend"].filter(Boolean).join(" · ")}</span>
                        <span className="ml-auto"><Score value={r.now} pct={r.pct} /></span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!list.length && <p className="mt-1.5 rounded-lg border border-dashed border-[var(--track-line)] px-2 py-2 text-center text-xs text-[var(--text-secondary)]">Nog niemand gescout</p>}
            {list.length > shown.length && <button type="button" className="mt-1.5 px-1 text-xs text-[var(--accent)] hover:underline" onClick={() => onMore(role.key)}>Alle {list.length} bekijken</button>}
          </section>
        );
      })}
    </div>
  );
}
