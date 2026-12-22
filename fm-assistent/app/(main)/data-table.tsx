"use client";

import { useMemo, useState } from "react";

/**
 * Sorteerbare tabel met zoekveld en filterknoppen. De server rendert de inhoud van elke cel; deze
 * component sorteert en filtert alleen in de browser, dus zonder nieuw verzoek naar de server.
 *
 * Een cel is een tekst/getal (wordt getoond en gebruikt om te sorteren) of { v, n }: v om te
 * sorteren, n om te tonen.
 */
export type Cell = string | number | null | undefined | { v: string | number | null | undefined; n: React.ReactNode };

export type Column = {
  key: string;
  label: React.ReactNode;
  title?: string;
  /** rechts uitlijnen, tabular-nums */
  num?: boolean;
  /** eerste klik sorteert oplopend (standaard: aflopend voor getallen, oplopend voor tekst) */
  asc?: boolean;
  sortable?: boolean;
};

export type Row = {
  id: string | number;
  cells: Record<string, Cell>;
  /** waarden waarop de filterknoppen matchen */
  tags?: string[];
  /** tekst waarin het zoekveld zoekt */
  search?: string;
  highlight?: boolean;
};

export type Filter = {
  label?: string;
  options: { value: string; label: string; title?: string }[];
  /** "" = alles */
  initial?: string;
};

type Sort = { key: string; dir: 1 | -1 } | null;

const isObj = (c: Cell): c is { v: string | number | null | undefined; n: React.ReactNode } =>
  typeof c === "object" && c !== null;
const valueOf = (c: Cell) => (isObj(c) ? c.v : c);
const nodeOf = (c: Cell) => (isObj(c) ? c.n : c ?? <span className="text-[var(--text-muted)]">–</span>);

const chip = (on: boolean) =>
  `rounded-md px-2 py-0.5 text-xs ${on ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;

export function DataTable({
  columns, rows, initialSort = null, filters = [], searchable = false, empty = "Niets gevonden.",
  maxHeight, toolbar,
}: {
  columns: Column[];
  rows: Row[];
  initialSort?: Sort;
  filters?: Filter[];
  searchable?: boolean;
  empty?: string;
  /** bv. "70vh": tabel krijgt eigen scrollgebied met vaste kop */
  maxHeight?: string;
  toolbar?: React.ReactNode;
}) {
  const [sort, setSort] = useState<Sort>(initialSort);
  const [q, setQ] = useState("");
  const [active, setActive] = useState<string[]>(filters.map((f) => f.initial ?? ""));

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) =>
      active.every((v) => !v || r.tags?.includes(v)) && (!needle || (r.search ?? "").toLowerCase().includes(needle)));
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = valueOf(a.cells[sort.key]);
        const y = valueOf(b.cells[sort.key]);
        // Lege waarden altijd onderaan, ongeacht de richting.
        const ex = x == null || x === "" || (typeof x === "number" && Number.isNaN(x));
        const ey = y == null || y === "" || (typeof y === "number" && Number.isNaN(y));
        if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "nl");
        return c * sort.dir;
      });
    }
    return out;
  }, [rows, sort, q, active]);

  const clickHeader = (col: Column) => {
    if (col.sortable === false) return;
    if (sort?.key === col.key) return setSort({ key: col.key, dir: sort.dir === 1 ? -1 : 1 });
    const sample = rows.map((r) => valueOf(r.cells[col.key])).find((v) => v != null);
    const firstAsc = col.asc ?? typeof sample !== "number";
    setSort({ key: col.key, dir: firstAsc ? 1 : -1 });
  };

  const hasBar = searchable || filters.length > 0 || toolbar;

  return (
    <div>
      {hasBar && (
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {searchable && (
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Zoek…"
              aria-label="Zoeken in de tabel"
              className="w-40 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-xs"
            />
          )}
          {filters.map((f, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1">
              {f.label && <span className="mr-0.5 text-xs text-[var(--text-muted)]">{f.label}</span>}
              {f.options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  title={o.title}
                  onClick={() => setActive((xs) => xs.map((x, j) => (j === i ? o.value : x)))}
                  className={chip(active[i] === o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          ))}
          {toolbar}
          <span className="ml-auto text-xs text-[var(--text-muted)]">{shown.length} van {rows.length}</span>
        </div>
      )}
      <div
        className={`-mx-4 overflow-auto px-4 ${maxHeight ? "dt-sticky" : ""}`}
        style={maxHeight ? { maxHeight } : undefined}
      >
        <table className={`dt ${maxHeight ? "dt-sticky" : ""}`}>
          <thead>
            <tr>
              {columns.map((c) => {
                const on = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    title={c.title}
                    className={`${c.num ? "num" : ""} ${c.sortable === false ? "" : "cursor-pointer select-none hover:text-[var(--text-primary)]"} ${on ? "text-[var(--text-primary)]" : ""}`}
                    onClick={() => clickHeader(c)}
                    aria-sort={on ? (sort!.dir === 1 ? "ascending" : "descending") : undefined}
                  >
                    {c.label}
                    {on && <span className="ml-0.5">{sort!.dir === 1 ? "▲" : "▼"}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={r.highlight ? "font-medium [&>td]:bg-[var(--surface-2)]" : undefined}>
                {columns.map((c) => (
                  <td key={c.key} className={c.num ? "num" : undefined}>{nodeOf(r.cells[c.key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="py-3 text-sm text-[var(--text-secondary)]">{empty}</p>}
      </div>
    </div>
  );
}
