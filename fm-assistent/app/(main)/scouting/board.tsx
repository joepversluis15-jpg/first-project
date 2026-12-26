import { nl, signed } from "@/lib/format";
import { Score, pctColor } from "../ui";
import type { Mode } from "@/lib/replace";
import { gain, gainColor, gainOrder, last, pairKey, type CardData, type Pair, type RoleSpot } from "./types";

const SHOW = 3;

/** Per rol jouw basisspeler met de beste kandidaten eronder. Lege rollen blijven staan: daar moet je nog scouten. */
export function Board({ mode, roles, cards, selected, onPick, onMore, all, chosen, onTick }: {
  mode: Mode; roles: RoleSpot[]; cards: CardData[]; selected: { id: string; role: string } | null; onPick: (id: string, role: string) => void; onMore: (role: string) => void; all: boolean;
  chosen: ReadonlyMap<string, Pair>; onTick: (list: Pair[], pair: Pair, shift: boolean) => void;
}) {
  return (
    <div className={all ? "" : "grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2.5"}>
      {roles.map((role) => {
        const list = cards.flatMap((c) => { const r = c.ratings.find((x) => x.key === role.key); return r ? [{ c, r }] : []; }).sort((x, y) => gainOrder(y.r, mode) - gainOrder(x.r, mode));
        const shown = all ? list : list.slice(0, SHOW);
        const pairs = shown.map(({ c, r }): Pair => ({ id: c.id, name: c.name, slot: r.slot, label: r.label }));
        const later = mode === "later", s = later ? role.later : role.starter, score = (later ? role.later?.score : role.starter?.now) ?? null;
        return (
          <section key={role.key} className="card px-2.5 pb-2.5 pt-2">
            <div className="flex items-baseline gap-2 px-1">
              <h2 className="truncate text-sm font-semibold" title={role.title}>{role.label}</h2>
              <span className="truncate text-xs text-[var(--text-muted)]">{role.title}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 rounded-lg bg-[var(--surface-2)] px-2 py-1 text-xs">
              <span className="shrink-0 text-[var(--text-muted)]">{later ? "Over 3 jaar" : "Nu"}</span>
              <span className="truncate font-medium">{s ? s.name : "niemand"}</span>
              <span className="ml-auto font-semibold tabular" style={{ color: pctColor(s?.pct) }}>{score != null ? nl(score, 1) : "–"}</span>
            </div>
            {(all || !list.length) && role.seek.length > 0 && (
              <dl className="mt-1.5 px-1 text-xs">
                <dt className="text-[var(--text-muted)]">Zoek in FM op, met minimaal het gemiddelde van je competitie:</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">{role.seek.map((x) => <span key={x.label} className="rounded-md bg-[var(--tint)] px-1.5 py-0.5">{x.label} <strong className="tabular">{x.norm}</strong></span>)}</dd>
              </dl>
            )}
            <ul className={all ? "mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-1.5" : "mt-1.5 flex flex-col gap-1"}>
              {shown.map(({ c, r }, i) => {
                const on = selected?.id === c.id && selected.role === role.key;
                return (
                  <li key={c.id} className="flex items-center gap-1.5">
                    <input type="checkbox" className="shrink-0 accent-[var(--accent-fill)]" aria-label={`${c.name} bij ${role.label} selecteren`} checked={chosen.has(pairKey(pairs[i]))} onChange={(e) => onTick(pairs, pairs[i], (e.nativeEvent as MouseEvent).shiftKey)} />
                    <button type="button" aria-pressed={on} onClick={() => onPick(c.id, role.key)} className={`tile tile-link min-w-0 flex-1 px-2 py-1 text-left ${on ? "!border-[var(--accent)] !bg-[var(--tint)]" : ""}`}>
                      <span className="flex items-baseline gap-2 text-[13px]">
                        <span className="truncate font-medium">{c.shortlist && <span className="text-[var(--series-4)]">★ </span>}{last(c.name)}</span>
                        <span className="ml-auto shrink-0 font-semibold tabular" style={{ color: gainColor(gain(r, mode) ?? 1) }}>{gain(r, mode) != null ? signed(gain(r, mode)!) : mode === "later" && r.future == null ? "?" : "vult gat"}</span>
                      </span>
                      <span className="flex items-baseline gap-2 text-xs text-[var(--text-muted)]">
                        <span className="truncate">{r.missing && <span className="text-[var(--critical)]">geen {r.missing} · </span>}{c.age && `${c.age} jr`}</span>
                        <span className="ml-auto shrink-0"><Score value={r.now} pct={r.pct} /> → {r.future == null ? "?" : <Score value={r.future} pct={r.futurePct} />}</span>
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
