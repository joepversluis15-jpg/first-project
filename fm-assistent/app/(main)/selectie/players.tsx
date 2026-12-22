"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import type { Reason } from "@/lib/scoring";
import { nl } from "@/lib/format";
import { Reasons, Score, button, chip } from "../ui";

export type RoleScore = {
  now: number; future: number; total: number; pct: number | null; futurePct: number | null; reasons: Reason[]; note: string | null;
};
export type PlayerRow = {
  uid: number; name: string; age: number | null; kind: "eerste" | "jeugd" | "verhuurd"; positions: string; spot: string | null; onLoan: boolean;
  scores: Record<string, RoleScore>; bestRole: string | null;
  /** rollen die hij nog niet kent: zijn score als hij de positie volledig leert */
  retrain: Record<string, { score: number; familiarity: number }>;
  /** past nergens in de tactiek: zijn beste gewone positie */
  outside: { label: string; now: number; future: number; total: number } | null;
  ca: number | null; pa: number | null; projectedCa: number | null;
  facts: [string, string][];
};
type Role = { key: string; label: string; title: string };
type SortKey = "name" | "age" | "now" | "future" | "total" | "pa";

const KINDS = [["eerste", "Eerste elftal"], ["jeugd", "Jeugd en reserves"], ["verhuurd", "Verhuurd"], ["", "Iedereen"]] as const;

export function Players({ rows, roles, focus }: { rows: PlayerRow[]; roles: Role[]; focus: string }) {
  const [kind, setKind] = useState<string>("eerste");
  const [role, setRole] = useState("");
  const [matrix, setMatrix] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const [open, setOpen] = useState<number | null>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // De cijfers in de rij horen bij de gekozen rol, anders bij zijn beste rol.
    const pick = (r: PlayerRow) => (role ? r.scores[role] : r.bestRole ? r.scores[r.bestRole] : r.outside) ?? null;
    const value = (x: { r: PlayerRow; s: ReturnType<typeof pick> }): string | number | null => {
      if (sort.key.startsWith("rol:")) return x.r.scores[sort.key.slice(4)]?.now ?? null;
      switch (sort.key as SortKey) {
        case "name": return x.r.name;
        case "age": return x.r.age;
        case "pa": return x.r.pa;
        default: return x.s?.[sort.key as "now" | "future" | "total"] ?? null;
      }
    };
    return rows
      .filter((r) => (!kind || r.kind === kind) && (!role || r.scores[role]) && (!needle || `${r.name} ${r.positions}`.toLowerCase().includes(needle)))
      .map((r) => ({ r, s: pick(r) }))
      .sort((x, y) => {
        const a = value(x), b = value(y);
        // Wie de rol nog moet leren staat altijd onder wie haar al kent.
        if (a == null && b == null && sort.key.startsWith("rol:")) {
          const k = sort.key.slice(4);
          return ((x.r.retrain[k]?.score ?? 0) - (y.r.retrain[k]?.score ?? 0)) * -1;
        }
        if (a == null || b == null) return a === b ? 0 : a == null ? 1 : -1;
        return (typeof a === "string" ? a.localeCompare(String(b), "nl") : a - Number(b)) * sort.dir;
      });
  }, [rows, kind, role, q, sort]);

  const th = (key: string, label: string, num = true, title?: string) => (
    <th
      key={key}
      className={num ? "num" : ""}
      aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        title={title}
        className={`whitespace-nowrap hover:text-[var(--text-primary)] ${sort.key === key ? "text-[var(--text-primary)]" : ""}`}
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === "name" || key === "age" ? 1 : -1 }))}
      >
        {label}{sort.key === key ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );
  const cols = matrix ? 2 + roles.length : 6;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {KINDS.map(([v, l]) => {
          const n = v ? rows.filter((r) => r.kind === v).length : rows.length;
          return n ? <button key={v} type="button" className={chip(kind === v)} onClick={() => setKind(v)}>{l} {n}</button> : null;
        })}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek speler" aria-label="Zoek speler"
          className="ml-auto w-40 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-xs" />
        <button type="button" className={chip(matrix)} aria-pressed={matrix} onClick={() => { setMatrix(!matrix); setSort({ key: "total", dir: -1 }); }}>Alle rollen naast elkaar</button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[var(--text-muted)]">Rol in je tactiek</span>
        <button type="button" className={chip(!role)} onClick={() => setRole("")}>Beste rol</button>
        {roles.map((r) => <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => setRole(role === r.key ? "" : r.key)}>{r.label}</button>)}
      </div>

      <section className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1">
        <table className="dt">
          <thead>
            <tr>
              {th("name", "Speler", false)}
              {th("age", "Leeftijd")}
              {matrix ? roles.map((r) => th(`rol:${r.key}`, r.label, true, r.title)) : (
                <>
                  <th>Rol</th>
                  {th("now", "Nu", true, "Score op deze rol, 1 tot 20")}
                  {th("future", "Over 3 jaar", true, "Verwachte score: groei per leeftijd zoals in jouw save, met PA als plafond")}
                  {th("total", "Totaal", true, `Nu en later samen, volgens je focus (${focus})`)}
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ r, s }) => {
              const key = role || r.bestRole;
              const isOpen = open === r.uid;
              const detail = key ? r.scores[key] : null;
              const full = s && "pct" in s ? s : null;
              return (
                <Fragment key={r.uid}>
                  <tr className="cursor-pointer" onClick={() => setOpen(isOpen ? null : r.uid)}>
                    <td className="max-w-64 truncate">
                      <button type="button" aria-expanded={isOpen} className="text-left font-medium" onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : r.uid); }}>
                        <span className="mr-1.5 inline-block w-2 text-[var(--text-muted)]">{isOpen ? "▾" : "▸"}</span>{r.name}
                      </button>
                      {r.spot && <span className="ml-2 text-xs text-[var(--accent)]" title="Staat in je opstelling">{r.spot}</span>}
                      {r.onLoan && <span className="ml-2 text-xs text-[var(--text-muted)]">huur</span>}
                    </td>
                    <td className="num">{r.age}</td>
                    {matrix ? roles.map((x) => (
                      <td key={x.key} className="num">{r.scores[x.key] ? <Score value={r.scores[x.key].now} pct={r.scores[x.key].pct} /> 
                        : r.retrain[x.key] ? (
                          <span className="tabular text-[var(--text-muted)] opacity-70" title={`Kent deze positie nog niet (${r.retrain[x.key].familiarity} van 20). Dit wordt zijn score als hij haar volledig leert.`}>
                            {nl(r.retrain[x.key].score, 1)}
                          </span>
                        ) : <span className="text-[var(--border)]">·</span>}</td>
                    )) : (
                      <>
                        <td className="text-xs text-[var(--text-secondary)]">{key ? roles.find((x) => x.key === key)!.label : <span title="Past niet in je tactiek">{r.outside?.label}, niet in tactiek</span>}</td>
                        <td className="num"><Score value={s?.now} pct={full?.pct} /></td>
                        <td className="num">{r.onLoan ? <span className="text-[var(--text-muted)]">weg</span> : <Score value={s?.future} pct={full?.futurePct} />}</td>
                        <td className="num"><Score value={s?.total} /></td>
                      </>
                    )}
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={cols} className="!whitespace-normal !bg-[var(--surface-2)]">
                        <div className="grid gap-4 p-2 md:grid-cols-3">
                          <div>
                            <h3 className="mb-1 text-xs font-semibold">Waarom deze score</h3>
                            {detail ? <Reasons reasons={detail.reasons} /> : <p className="text-xs text-[var(--text-muted)]">Hij speelt geen positie uit je tactiek.</p>}
                            {detail?.note && <p className="mt-1 text-xs text-[var(--critical)]">{detail.note}</p>}
                          </div>
                          <div>
                            <h3 className="mb-1 text-xs font-semibold">Potentie en rollen</h3>
                            <p className="tabular text-xs">CA {r.ca ?? "–"} · verwacht {r.projectedCa ?? "–"} · PA {r.pa ?? "–"}</p>
                            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                              {roles.filter((x) => r.scores[x.key]).map((x) => (
                                <span key={x.key}>{x.label} <Score value={r.scores[x.key].now} pct={r.scores[x.key].pct} /></span>
                              ))}
                            </p>
                            <p className="mt-1.5 text-xs text-[var(--text-muted)]">Posities: {r.positions || "–"}</p>
                          </div>
                          <div>
                            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                              {r.facts.map(([k, v]) => <Fragment key={k}><dt className="text-[var(--text-muted)]">{k}</dt><dd>{v}</dd></Fragment>)}
                            </dl>
                            <div className="mt-2 flex gap-2">
                              <Link href={`/speler/${r.uid}`} className={button}>Profiel en groei</Link>
                              <Link href={`/vergelijk?a=${r.uid}${key ? `&rol=${encodeURIComponent(key)}` : ""}`} className={button}>Vergelijk</Link>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="py-4 text-sm text-[var(--text-secondary)]">Geen spelers gevonden. Kies een andere rol of groep.</p>}
      </section>
      <p className="text-xs text-[var(--text-muted)]">
        {matrix && "Dun en grijs: die positie kent hij nog niet, dit wordt zijn score als je hem volledig omschoolt. "}
        Kleur: groen is top 25% en rood onderste 25% van de basisspelers op die positie in je competitie. Totaal weegt nu en later volgens je focus ({focus}). {nl(shown.length)} spelers.
      </p>
    </div>
  );
}
