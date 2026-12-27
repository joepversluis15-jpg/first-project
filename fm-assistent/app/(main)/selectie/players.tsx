"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { RETRAIN_MAX_AGE, type Reason } from "@/lib/scoring";
import type { Axis, Distribution } from "@/lib/profile";
import { money, nl } from "@/lib/format";
import { attrLabel } from "@/lib/attributes";
import type { Growth } from "@/lib/potential";
import { Ability, PlayerRadar, Spread } from "../graphics";
import { Fold, GrowthBar, GrowthTag, Reasons, Ring, Score, button, chip, pctColor } from "../ui";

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
  growth: Growth | null;
  value: number | null; /** contract, of huur als hij gehuurd is */ contractEnd: string | null;
  facts: [string, string][];
};
type Role = { key: string; label: string; title: string; group: string; spread: Distribution | null };
type SortKey = "name" | "age" | "now" | "future" | "total" | "pa" | "groei" | "value" | "contract";

const KINDS = [["eerste", "Eerste elftal"], ["jeugd", "Jeugd"], ["verhuurd", "Verhuurd"], ["", "Iedereen"]] as const;

export function Players({ rows, roles, focus, competition }: { rows: PlayerRow[]; roles: Role[]; focus: string; competition: string }) {
  const [kind, setKind] = useState<string>("eerste");
  const [role, setRole] = useState("");
  const [matrix, setMatrix] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "total", dir: -1 });
  const [selected, setSelected] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Part | null>("waarom");
  // Eén deel tegelijk open, zodat het profiel op het scherm past.
  const toggle = (p: Part) => setOpen((old) => (old === p ? null : p));

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // De cijfers in de rij horen bij de gekozen rol, anders bij zijn beste rol.
    const pick = (r: PlayerRow) => (role ? r.scores[role] : r.bestRole ? r.scores[r.bestRole] : r.outside) ?? null;
    const value = (x: { r: PlayerRow; s: ReturnType<typeof pick> }): string | number | null => {
      if (sort.key.startsWith("rol:")) return x.r.scores[sort.key.slice(4)]?.now ?? null;
      switch (sort.key as SortKey) {
        case "name": return x.r.name;
        case "age": return x.r.age;
        case "pa": return x.r.growth?.pa ?? null;
        // Eerst wie vastzit en met een nieuw contract verder kan, dan wie het meest groeit.
        case "groei": { const g = x.r.growth; return g && (g.contract ? 1000 + g.pa - g.ca : (g.expected ?? g.ca) - g.ca); }
        case "value": return x.r.value;
        case "contract": return x.r.contractEnd;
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

  // Een hoog maximum: het beste kwart van je eerste elftal.
  const high = useMemo(() => {
    const list = rows.flatMap((r) => (r.kind === "eerste" && r.growth ? [r.growth.pa] : [])).sort((a, b) => b - a);
    return list[Math.floor((list.length - 1) / 4)] ?? Infinity;
  }, [rows]);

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
    <div className="flex flex-col gap-2">
      <div className="bar">
        <span className="seg">
          {KINDS.map(([v, l]) => {
            const n = v ? rows.filter((r) => r.kind === v).length : rows.length;
            return n ? <button key={v} type="button" className={chip(kind === v)} onClick={() => setKind(v)}>{l} <span className="tabular opacity-60">{n}</span></button> : null;
          })}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span className="seg">
            <button type="button" className={chip(!role)} onClick={() => setRole("")}>Beste rol</button>
            {roles.map((r) => <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => setRole(role === r.key ? "" : r.key)}>{r.label}</button>)}
          </span>
        </span>
        <span className="ml-auto flex items-center gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek speler" aria-label="Zoek speler" className="field w-24 px-2 py-1 text-xs" />
          <button type="button" className={chip(matrix)} aria-pressed={matrix} onClick={() => { setMatrix(!matrix); setSort({ key: "total", dir: -1 }); }}>Rollen vergelijken</button>
        </span>
      </div>

      <div className={`grid items-start gap-3 ${matrix ? "xl:grid-cols-[minmax(0,1fr)_20rem]" : "lg:grid-cols-[minmax(0,1fr)_20rem]"}`}>
        <section className="card overflow-x-auto px-3 py-2">
          {/* Vaste kolommen: sorteren, filteren of iemand kiezen verschuift niets. */}
          <table className="dt table-fixed" style={{ minWidth: matrix ? `${18.5 + roles.length * 3.9}rem` : "50rem" }}>
            <colgroup>
              <col style={{ width: matrix ? "15rem" : undefined }} />
              <col style={{ width: matrix ? "3.5rem" : "2.8rem" }} />
              {!matrix && <>{["4.2rem", "3.4rem", "3.8rem", "4rem", "6.8rem", "4.7rem", "4.5rem", "4.2rem"].map((width, i) => <col key={i} style={{ width }} />)}</>}
            </colgroup>
            <thead>
              <tr>
                {th("name", "Speler", false)}
                {th("age", "Lft", true, "Leeftijd")}
                {matrix ? roles.map((r) => th(`rol:${r.key}`, r.label, true, r.title)) : (
                  <>
                    <th>Rol</th>
                    {th("now", "Nu", true, "Score op deze rol, 1 tot 20")}
                    {th("future", "3 jaar", true, "Verwachte score over drie jaar: groei per leeftijd zoals in jouw save, tot het punt waar FM zijn groei stopt")}
                    {th("total", "Totaal", true, `Nu en later samen, volgens je focus (${focus})`)}
                    {th("pa", "Maximum", true, "Potential Ability: zo goed kan hij ooit worden, op de schaal van FM tot 200. Vol is nu, licht is wat er nog bij kan.")}
                    {th("groei", "Groei", true, "Verwachte groei in drie jaar (CA). Sorteer hierop en wie vastzit staat bovenaan: een nieuw contract kan zijn grens verschuiven.")}
                    {th("contract", "Contract", true, "Loopt af, bij een huurling het einde van de huur")}
                    {th("value", "Waarde")}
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
                      {r.spot && <span className="ml-2 rounded bg-[var(--tint)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]" title={`Staat in je opstelling als ${r.spot}`}>{r.spot.replace(" links", " L").replace(" rechts", " R").replace(" midden", " C")}</span>}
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
                        <td>{r.growth ? (
                          <span className="flex items-center gap-2">
                            <GrowthBar g={r.growth} className="min-w-0 flex-1" />
                            <span className={`display tabular w-9 rounded-full py-0.5 text-center font-semibold leading-none ${r.growth.pa >= high ? "bg-[var(--tint)] text-[var(--accent)]" : ""}`}>{r.growth.pa}</span>
                          </span>
                        ) : "–"}</td>
                        <td className="num">{r.growth ? <GrowthTag g={r.growth} /> : "–"}</td>
                        <td className="num text-[var(--text-secondary)]">{r.contractEnd ? r.contractEnd.slice(0, 7).split("-").reverse().join("-") : "–"}</td>
                        <td className="num text-[var(--text-secondary)]">{money(r.value).replace(" mln", "M")}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="py-4 text-sm text-[var(--text-secondary)]">Geen spelers gevonden. Kies een andere rol of groep.</p>}
        </section>
        <div ref={panel} className="min-w-0 scroll-mt-20 lg:sticky lg:top-3 lg:max-h-[calc(100vh/var(--zoom)-1.5rem)] lg:overflow-y-auto [scrollbar-color:rgb(30_34_80/0.25)_transparent] [scrollbar-width:thin]">
          {current && <Dossier key={`${current.r.uid}-${role}`} r={current.r} roles={roles} initial={role || current.r.bestRole} competition={competition} open={open} toggle={toggle} />}
        </div>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {matrix && "Dun en grijs: die positie kent hij nog niet, dit wordt zijn score als je hem volledig omschoolt. "}
        Kleur: groen is top 25% en rood onderste 25% van de basisspelers op die positie in je competitie. {!matrix && Number.isFinite(high) && `Paars bij Maximum: ${high} of hoger, het beste kwart van je eerste elftal. `}Totaal weegt nu en later volgens je focus ({focus}). {nl(shown.length)} spelers.
      </p>
    </div>
  );
}

type Part = "waarom" | "competitie" | "contract";

/** Eén speler in het kort; elk onderdeel klapt open. Er is er één tegelijk open, en die blijft open bij de volgende speler. */
function Dossier({ r, roles, initial, competition, open, toggle }: { r: PlayerRow; roles: Role[]; initial: string | null; competition: string; open: Part | null; toggle: (p: Part) => void }) {
  const [key, setKey] = useState(initial);
  const role = roles.find((x) => x.key === key) ?? null;
  const s = key ? r.scores[key] : null;
  const mine = roles.filter((x) => r.scores[x.key]);
  const fold = (p: Part) => ({ open: open === p, onToggle: () => toggle(p) });
  const { growth } = r;
  const warnings = [s?.note, ...r.facts.filter(([k]) => k === "Let op").map(([, v]) => v)].filter(Boolean);
  const facts = r.facts.filter(([k]) => k !== "Let op");
  const until = facts.find(([k]) => k === "Contract tot" || k === "Huur tot");
  const top = s?.reasons.filter((x) => Math.abs(x.goals) >= 0.15).slice(0, 2).map((x) => `${attrLabel(x.key)} ${nl(x.value)}`).join(", ");
  return (
    <section className="card" aria-label={`Dossier van ${r.name}`}>
      <div className="px-3 py-2">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="display truncate text-[17px] font-semibold leading-tight">{r.name}</h2>
            <p className="truncate text-xs text-[var(--text-muted)]">{[r.age && `${r.age} jaar`, r.positions, r.onLoan && "gehuurd"].filter(Boolean).join(" · ")}</p>
            {mine.length > 0 && (
              <div className="seg mt-1.5">
                {mine.map((x) => <button key={x.key} type="button" title={x.title} aria-pressed={x.key === key} className={chip(x.key === key)} onClick={() => setKey(x.key)}>{x.label} <span className="tabular font-semibold" style={x.key === key ? undefined : { color: pctColor(r.scores[x.key].pct) }}>{nl(r.scores[x.key].now, 1)}</span></button>)}
              </div>
            )}
          </div>
          {s && role && (
            <dl className="flex shrink-0 gap-1">
              <Ring small label="Nu" value={s.now} pct={s.pct} />
              <Ring small label="Over 3 jr" value={r.onLoan ? null : s.future} pct={r.onLoan ? null : s.futurePct} hint="Gehuurd: hij vertrekt" />
            </dl>
          )}
        </div>
        {!s && <p className="mt-2 text-xs text-[var(--text-secondary)]">Hij speelt geen positie uit je tactiek{r.outside ? `. Als ${r.outside.label.toLowerCase()} scoort hij ${nl(r.outside.now, 1)}` : ""}. Daarom is er geen vergelijking met de competitie.</p>}
        {warnings.map((w) => <p key={w} className="mt-2 text-xs text-[var(--critical)]">{w}</p>)}
      </div>
      {growth && (
        <div className="border-t border-[var(--border)] px-3 py-2">
          <div className="mb-2 flex items-center justify-between text-xs"><h3 className="font-semibold" title="CA is hoe goed hij nu is, PA hoe goed hij ooit kan worden. FM rekent van 1 tot 200.">Groei</h3><GrowthTag g={growth} /></div>
          <Ability ca={growth.ca} expected={growth.expected} ceiling={growth.ceiling} pa={growth.pa} />
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{growth.text}</p>
        </div>
      )}
      {s && role && (
        <>
          <Fold title="Waarom deze score" brief={top || "rond het gemiddelde"} {...fold("waarom")}>
            <Reasons reasons={s.reasons} max={5} />
            <p className="mt-2 text-xs text-[var(--text-muted)]">Doelsaldo per seizoen tegenover de gemiddelde basisspeler.</p>
          </Fold>
          <Fold title="Tegenover de competitie" brief={s.pct == null ? role.label : s.pct === 0 ? "lager dan iedereen" : `beter dan ${s.pct}%`} tone={pctColor(s.pct)} {...fold("competitie")}>
            <p className="mb-1.5 truncate text-xs text-[var(--text-muted)]">{role.spread ? `${role.spread.n} basisspelers` : "Basisspelers"} in de {competition}, zelfde positie: {role.group}</p>
            <PlayerRadar compact profile={s.profile} counting={s.counting} spread={role.spread && (
              <div className="pt-2">
                <Spread d={role.spread} now={s.now} future={r.onLoan ? null : s.future} pct={s.pct} />
                <p className="text-xs text-[var(--text-muted)]">Elke balk telt de basisspelers met die score.</p>
              </div>
            )} />
          </Fold>
        </>
      )}
      <Fold title="Contract en seizoen" brief={until ? `tot ${until[1]}` : ""} {...fold("contract")}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {facts.map(([k, v]) => <div key={k} className={v.length > 24 ? "col-span-2" : ""}><dt className="text-[var(--text-muted)]">{k}</dt><dd className="font-medium">{v}</dd></div>)}
        </dl>
      </Fold>
      <div className="flex gap-2 border-t border-[var(--border)] px-3 py-2">
        <Link href={`/speler/${r.uid}`} className={`${button} flex-1`}>Profiel en groei</Link>
        <Link href={`/vergelijk?a=${r.uid}${key ? `&rol=${encodeURIComponent(key)}` : ""}`} className={`${button} flex-1`}>Vergelijk</Link>
      </div>
    </section>
  );
}
