"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { RETRAIN_MAX_AGE, type Reason } from "@/lib/scoring";
import type { Axis, Distribution } from "@/lib/profile";
import { nl } from "@/lib/format";
import { Ability, PlayerRadar, Spread } from "../graphics";
import { Reasons, Ring, Score, button, chip, pctColor } from "../ui";

export type RoleScore = {
  now: number; future: number; total: number; pct: number | null; futurePct: number | null; reasons: Reason[]; note: string | null;
  /** tegenover de basisspelers op deze positie: de acht FM-categorieën, en de attributen die tellen */
  profile: Axis[]; counting: Axis[];
};
export type PlayerRow = {
  uid: number; name: string; age: number | null; kind: "eerste" | "jeugd" | "verhuurd"; positions: string; spot: string | null; onLoan: boolean;
  scores: Record<string, RoleScore>; bestRole: string | null;
  /** rollen die hij nog niet kent: zijn score als hij de positie volledig leert */
  retrain: Record<string, { score: number; familiarity: number }>;
  /** past nergens in de tactiek: zijn beste gewone positie */
  outside: { label: string; now: number; future: number; total: number } | null;
  ca: number | null; pa: number | null; projectedCa: number | null;
  /** CA waarop zijn groei nu stopt; leeg als dat onbekend is */
  ceiling: number | null; stuck: boolean;
  facts: [string, string][];
};
type Role = { key: string; label: string; title: string; group: string; spread: Distribution | null };
type SortKey = "name" | "age" | "now" | "future" | "total" | "pa";

const KINDS = [["eerste", "Eerste elftal"], ["jeugd", "Jeugd en reserves"], ["verhuurd", "Verhuurd"], ["", "Iedereen"]] as const;

export function Players({ rows, roles, focus, competition }: { rows: PlayerRow[]; roles: Role[]; focus: string; competition: string }) {
  const [kind, setKind] = useState<string>("eerste");
  const [role, setRole] = useState("");
  const [matrix, setMatrix] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const [selected, setSelected] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);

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
        {label}<span aria-hidden="true" className={sort.key === key ? "" : "invisible"}>{sort.key === key && sort.dir === 1 ? " ▲" : " ▼"}</span>
      </button>
    </th>
  );
  // Er staat altijd iemand in het paneel: wie je aanklikte, anders de bovenste.
  const current = shown.find((x) => x.r.uid === selected) ?? shown[0] ?? null;
  const choose = (uid: number) => {
    setSelected(uid);
    // Op een smal scherm staat het paneel onder de lijst.
    const box = panel.current?.getBoundingClientRect();
    if (box && box.top > window.innerHeight - 200) panel.current!.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="bar">
        <span className="seg">
          {KINDS.map(([v, l]) => {
            const n = v ? rows.filter((r) => r.kind === v).length : rows.length;
            return n ? <button key={v} type="button" className={chip(kind === v)} onClick={() => setKind(v)}>{l} <span className="tabular opacity-60">{n}</span></button> : null;
          })}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span className="eyebrow">Rol</span>
          <span className="seg">
            <button type="button" className={chip(!role)} onClick={() => setRole("")}>Beste rol</button>
            {roles.map((r) => <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => setRole(role === r.key ? "" : r.key)}>{r.label}</button>)}
          </span>
        </span>
        <span className="ml-auto flex items-center gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek speler" aria-label="Zoek speler" className="field w-36 px-2.5 py-1 text-xs" />
          <button type="button" className={chip(matrix)} aria-pressed={matrix} onClick={() => { setMatrix(!matrix); setSort({ key: "total", dir: -1 }); }}>Alle rollen naast elkaar</button>
        </span>
      </div>

      <div className={`grid items-start gap-3 ${matrix ? "xl:grid-cols-[minmax(0,1fr)_26rem]" : "lg:grid-cols-[minmax(0,1fr)_minmax(24rem,min(45%,44rem))]"}`}>
        <section className="card overflow-x-auto px-3 py-2">
          {/* Vaste kolommen: sorteren, filteren of iemand kiezen verschuift niets. */}
          <table className="dt table-fixed" style={{ minWidth: matrix ? `${18.5 + roles.length * 3.9}rem` : "33rem" }}>
            <colgroup>
              <col style={{ width: matrix ? "15rem" : undefined }} />
              <col style={{ width: matrix ? "3.5rem" : "4.5rem" }} />
              {!matrix && <><col style={{ width: "5.5rem" }} /><col style={{ width: "5rem" }} /><col style={{ width: "5rem" }} /><col style={{ width: "5.5rem" }} /></>}
            </colgroup>
            <thead>
              <tr>
                {th("name", "Speler", false)}
                {th("age", "Lft", true, "Leeftijd")}
                {matrix ? roles.map((r) => th(`rol:${r.key}`, r.label, true, r.title)) : (
                  <>
                    <th>Rol</th>
                    {th("now", "Nu", true, "Score op deze rol, 1 tot 20")}
                    {th("future", "3 jaar", true, "Verwachte score over drie jaar: groei per leeftijd zoals in jouw save, met PA als plafond")}
                    {th("total", "Totaal", true, `Nu en later samen, volgens je focus (${focus})`)}
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map(({ r, s }) => {
                const key = role || r.bestRole;
                const full = s && "pct" in s ? s : null;
                return (
                  <tr key={r.uid} aria-selected={current?.r.uid === r.uid} className="cursor-pointer" onClick={() => choose(r.uid)}>
                    <td className="truncate">
                      <button type="button" className="font-medium" onClick={(e) => { e.stopPropagation(); choose(r.uid); }}>{r.name}</button>
                      {r.spot && <span className="ml-2 rounded bg-[rgb(165_151_255/0.16)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]" title="Staat in je opstelling">{r.spot}</span>}
                      {r.onLoan && <span className="ml-2 text-xs text-[var(--text-muted)]">huur</span>}
                    </td>
                    <td className="num text-[var(--text-secondary)]">{r.age}</td>
                    {matrix ? roles.map((x) => (
                      <td key={x.key} className="num">{r.scores[x.key] ? <Score value={r.scores[x.key].now} pct={r.scores[x.key].pct} />
                        : r.retrain[x.key] ? (
                          <span className="tabular text-[var(--text-muted)] opacity-70" title={`Kent deze positie nog niet (${r.retrain[x.key].familiarity} van 20). Dit wordt zijn score als hij haar volledig leert${(r.age ?? 0) > RETRAIN_MAX_AGE ? ", maar op zijn leeftijd lukt dat nauwelijks" : ""}.`}>
                            {nl(r.retrain[x.key].score, 1)}
                          </span>
                        ) : <span className="text-[var(--border)]">·</span>}</td>
                    )) : (
                      <>
                        <td className="truncate text-xs text-[var(--text-secondary)]">{key ? roles.find((x) => x.key === key)!.label : <span title={`${r.outside?.label}: past niet in je tactiek`}>geen</span>}</td>
                        <td className="num"><Score value={s?.now} pct={full?.pct} /></td>
                        <td className="num">{r.onLoan ? <span className="text-[var(--text-muted)]">weg</span> : <Score value={s?.future} pct={full?.futurePct} />}</td>
                        <td className="num"><Score value={s?.total} /></td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="py-4 text-sm text-[var(--text-secondary)]">Geen spelers gevonden. Kies een andere rol of groep.</p>}
        </section>
        <div ref={panel} className="min-w-0 scroll-mt-20 lg:sticky lg:top-[4.5rem]">
          {current && <Dossier key={`${current.r.uid}-${role}`} r={current.r} roles={roles} initial={role || current.r.bestRole} competition={competition} />}
        </div>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {matrix && "Dun en grijs: die positie kent hij nog niet, dit wordt zijn score als je hem volledig omschoolt. "}
        Kleur: groen is top 25% en rood onderste 25% van de basisspelers op die positie in je competitie. Totaal weegt nu en later volgens je focus ({focus}). {nl(shown.length)} spelers.
      </p>
    </div>
  );
}

/** Alles over één speler: hoe goed hij is tegenover de basisspelers op zijn positie, en waarom. */
function Dossier({ r, roles, initial, competition }: { r: PlayerRow; roles: Role[]; initial: string | null; competition: string }) {
  const [key, setKey] = useState(initial);
  const role = roles.find((x) => x.key === key) ?? null;
  const s = key ? r.scores[key] : null;
  const mine = roles.filter((x) => r.scores[x.key]);
  return (
    <section className="card" aria-label={`Dossier van ${r.name}`}>
      <div className="flex items-start gap-3 border-b border-[var(--border)] p-4">
        <div className="min-w-0 flex-1">
          <h2 className="display truncate text-[28px] font-semibold leading-tight">{r.name}</h2>
          <p className="truncate text-xs text-[var(--text-muted)]">{[r.age && `${r.age} jaar`, r.positions, r.onLoan && "gehuurd"].filter(Boolean).join(" · ")}</p>
          {mine.length > 0 && (
            <div className="seg mt-2">
              {mine.map((x) => <button key={x.key} type="button" title={x.title} aria-pressed={x.key === key} className={chip(x.key === key)} onClick={() => setKey(x.key)}>{x.label} <span className="tabular font-semibold" style={x.key === key ? undefined : { color: pctColor(r.scores[x.key].pct) }}>{nl(r.scores[x.key].now, 1)}</span></button>)}
            </div>
          )}
        </div>
        {s && role && (
          <dl className="flex shrink-0 gap-1.5">
            <Ring label="Nu" value={s.now} pct={s.pct} />
            <Ring label="Over 3 jr" value={r.onLoan ? null : s.future} pct={r.onLoan ? null : s.futurePct} hint="Gehuurd: hij vertrekt" />
          </dl>
        )}
      </div>
      <div className="flex flex-col gap-3 p-3">
        {s && role ? (
          <>
            <div className="tile p-3">
              <h3 className="title">Tegenover {role.spread ? `${role.spread.n} basisspelers` : "de basisspelers"} in de {competition}</h3>
              <p className="mb-2 text-xs text-[var(--text-muted)]">Zelfde positie: {role.group}</p>
              <PlayerRadar profile={s.profile} counting={s.counting} />
            </div>
            {role.spread && (
              <div className="tile p-3">
                <h3 className="title mb-1">{s.pct === 0 ? `Lager dan alle basisspelers als ${role.label}` : s.pct != null ? `Beter dan ${s.pct}% als ${role.label}` : `Verdeling als ${role.label}`}</h3>
                <Spread d={role.spread} now={s.now} future={r.onLoan ? null : s.future} pct={s.pct} />
                <p className="text-xs text-[var(--text-muted)]">Elke balk telt de basisspelers met die score.</p>
              </div>
            )}
            <div className="tile p-3">
              <h3 className="title mb-2">Waarom deze score</h3>
              <Reasons reasons={s.reasons} max={5} />
              <p className="mt-2 text-xs text-[var(--text-muted)]">Doelsaldo per seizoen tegenover de gemiddelde basisspeler.</p>
              {s.note && <p className="mt-1 text-xs text-[var(--critical)]">{s.note}</p>}
            </div>
          </>
        ) : <p className="tile p-3 text-sm text-[var(--text-secondary)]">Hij speelt geen positie uit je tactiek{r.outside ? `. Als ${r.outside.label.toLowerCase()} scoort hij ${nl(r.outside.now, 1)}` : ""}. Daarom is er geen vergelijking met de competitie.</p>}
        <div className="tile p-3">
          <h3 className="title mb-3">Groeiruimte</h3>
          <Ability ca={r.ca} expected={r.projectedCa} ceiling={r.ceiling} pa={r.pa} />
          {r.stuck && !r.onLoan && <p className="mt-2 text-xs text-[var(--text-secondary)]">Hij zit aan zijn plafond en groeit nu niet meer. Een nieuw contract geeft meestal een nieuwe worp.</p>}
        </div>
        <dl className="tile grid grid-cols-2 gap-x-4 gap-y-2 p-3 text-xs">
          {r.facts.map(([k, v]) => <div key={k} className={v.length > 24 ? "col-span-2" : ""}><dt className="text-[var(--text-muted)]">{k}</dt><dd className="font-medium">{v}</dd></div>)}
        </dl>
        <div className="flex gap-2">
          <Link href={`/speler/${r.uid}`} className={`${button} flex-1`}>Profiel en groei</Link>
          <Link href={`/vergelijk?a=${r.uid}${key ? `&rol=${encodeURIComponent(key)}` : ""}`} className={`${button} flex-1`}>Vergelijk</Link>
        </div>
      </div>
    </section>
  );
}
