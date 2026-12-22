"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, useTransition } from "react";
import type { Reason } from "@/lib/scoring";
import type { Verdict } from "@/lib/verdict";
import { nl, signed } from "@/lib/format";
import { Reasons, Score, button, chip } from "../ui";
import { deleteScouted, updateScouted } from "./actions";

export type CardRating = {
  key: string; label: string; now: number; low: number; high: number; future: number | null; total: number; pct: number | null; coverage: number;
  verdict: Verdict; starter: string | null; starterUid: number | null; goals: number; reasons: Reason[]; missing: string | null;
};
export type CardData = {
  id: string; uid: number | null; name: string; age: number | null; club: string | null; positions: string;
  caStars: number | null; paStars: number | null; shortlist: boolean; note: string; price: string | null; amount: number | null; seen: string;
  ratings: CardRating[]; facts: [string, string][]; scoutNote: string | null;
};
type SortKey = "winst" | "totaal" | "nu" | "later" | "leeftijd" | "prijs" | "nieuw";
const SORTS: [SortKey, string][] = [
  ["winst", "Meeste winst voor jou"], ["totaal", "Totaalscore"], ["nu", "Score nu"], ["later", "Score over 3 jaar"], ["leeftijd", "Jongste eerst"], ["prijs", "Goedkoopste eerst"], ["nieuw", "Laatst bekeken"],
];
const TONE = { goed: "var(--good)", neutraal: "var(--text-secondary)", slecht: "var(--critical)" };
const PAGE = 12;

export function Cards({ cards, roles, initialRole, focus }: {
  cards: CardData[]; roles: { key: string; label: string; title: string }[]; initialRole: string; focus: string;
}) {
  const [role, setRole] = useState(initialRole);
  const [sort, setSort] = useState<SortKey>("winst");
  const [shortlist, setShortlist] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const { fits, rest } = useMemo(() => {
    const list = cards.filter((c) => !shortlist || c.shortlist).map((c) => ({ c, r: (role ? c.ratings.find((x) => x.key === role) : c.ratings[0]) ?? null }));
    const value = ({ c, r }: (typeof list)[number]): number | null => {
      switch (sort) {
        case "winst": return r && r.verdict.diff;
        case "totaal": return r && r.total;
        case "nu": return r && r.now;
        case "later": return r && r.future;
        case "leeftijd": return c.age == null ? null : -c.age;
        case "prijs": return c.amount == null ? null : -c.amount;
        case "nieuw": return new Date(c.seen).getTime();
      }
    };
    const ordered = [...list].sort((x, y) => (value(y) ?? -Infinity) - (value(x) ?? -Infinity) || 0);
    return { fits: ordered.filter((x) => x.r), rest: role ? [] : ordered.filter((x) => !x.r) };
  }, [cards, role, sort, shortlist]);

  if (!cards.length) return <p className="py-6 text-sm text-[var(--text-secondary)]">Nog niemand gescout. Maak in FM een screenshot van een spelersprofiel en plak hem hierboven.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={chip(!role)} onClick={() => { setRole(""); setLimit(PAGE); }}>Alle rollen</button>
        {roles.map((r) => {
          const n = cards.filter((c) => c.ratings.some((x) => x.key === r.key)).length;
          return <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => { setRole(role === r.key ? "" : r.key); setLimit(PAGE); }}>{r.label} {n}</button>;
        })}
        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" aria-pressed={shortlist} className={chip(shortlist)} onClick={() => setShortlist(!shortlist)}>★ Shortlist {cards.filter((c) => c.shortlist).length}</button>
          <select aria-label="Sorteren" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-1.5 py-1 text-xs">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </span>
      </div>

      {fits.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Geen gescoute spelers met deze filters.</p>}
      <ul className="grid items-start gap-2 lg:grid-cols-2">
        {fits.slice(0, limit).map(({ c, r }) => <PlayerCard key={c.id} c={c} r={r!} focus={focus} />)}
      </ul>
      {fits.length > limit && <button type="button" className={`${button} self-start`} onClick={() => setLimit(limit + PAGE)}>Meer tonen ({fits.length - limit})</button>}

      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-[var(--text-secondary)]">{rest.length} spelers zonder score: positie niet in je tactiek, of te weinig attributen bekend</summary>
          <ul className="mt-2 flex flex-col gap-1 text-xs">
            {rest.map(({ c }) => (
              <li key={c.id} className="flex items-baseline gap-2">
                <span className="font-medium">{c.name}</span>
                <span className="text-[var(--text-muted)]">{[c.age, c.club, c.positions || "positie onbekend"].filter(Boolean).join(" · ")}</span>
                <Remove id={c.id} name={c.name} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function PlayerCard({ c, r, focus }: { c: CardData; r: CardRating; focus: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const sure = r.high - r.low < 0.6;
  return (
    <li className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{c.name}</div>
          <div className="truncate text-xs text-[var(--text-muted)]">{[c.age && `${c.age} jaar`, c.club, c.price].filter(Boolean).join(" · ")}</div>
        </div>
        <dl className="flex shrink-0 gap-4 text-right">
          <div><dt className="text-[11px] text-[var(--text-muted)]">{r.label} nu</dt><dd><Score value={r.now} pct={r.pct} big /></dd></div>
          <div><dt className="text-[11px] text-[var(--text-muted)]">Over 3 jr</dt><dd className="text-2xl">{r.future != null ? <Score value={r.future} /> : <span className="text-[var(--text-muted)]" title="Vul de sterren in bij Meer">?</span>}</dd></div>
        </dl>
      </div>
      <p className="mt-1.5 text-sm">
        <strong style={{ color: TONE[r.verdict.tone] }}>{r.verdict.label}</strong>
        {r.starter && <span className="text-[var(--text-secondary)]"> ten opzichte van {r.starter} ({signed(r.verdict.diff)})</span>}
      </p>
      <div className="mt-2 flex items-center gap-2">
        {c.uid != null && <Link className={button} href={`/vergelijk?a=${r.starterUid ?? ""}&b=${c.uid}&rol=${encodeURIComponent(r.key)}`}>Vergelijk</Link>}
        <button type="button" className={button} aria-pressed={c.shortlist} disabled={pending} onClick={() => start(() => updateScouted(c.id, { shortlist: !c.shortlist }))}>{c.shortlist ? "★ Op shortlist" : "☆ Shortlist"}</button>
        <button type="button" className={`${button} ml-auto`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Minder ▴" : "Meer ▾"}</button>
      </div>
      {open && (
        <div className="mt-3 grid gap-4 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-xs font-semibold">Waarom deze score als {r.label}</h3>
            <Reasons reasons={r.reasons} />
            {r.missing && <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{r.missing} staat niet bij zijn posities. Die moet hij leren, tot dan valt hij lager uit dan deze score.</p>}
            {(!sure || r.coverage < 1) && (
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                {!sure && `Je scouts weten het nog niet precies: tussen ${nl(r.low, 1)} en ${nl(r.high, 1)}. `}
                {r.coverage < 1 && `${Math.round(r.coverage * 100)}% van de weging is bekend.`}
              </p>
            )}
            {c.ratings.length > 1 && (
              <p className="mt-2 flex flex-wrap gap-x-3 text-xs">{c.ratings.map((x) => <span key={x.key}>{x.label} <Score value={x.now} pct={x.pct} /></span>)}</p>
            )}
            {r.starter && <p className="mt-2 text-xs text-[var(--text-muted)]">Als basisspeler nu ongeveer {signed(r.goals)} doelsaldo per seizoen. Het oordeel weegt ook later (focus {focus}).</p>}
          </div>
          <div className="flex flex-col gap-2">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
              {c.facts.map(([k, v]) => <Fragment key={k}><dt className="text-[var(--text-muted)]">{k}</dt><dd>{v}</dd></Fragment>)}
              <dt className="text-[var(--text-muted)]">Posities</dt><dd>{c.positions}</dd>
            </dl>
            <div className="flex gap-3 text-xs">
              <Stars label="Sterren nu" value={c.caStars} onChange={(v) => updateScouted(c.id, { ca_stars: v })} />
              <Stars label="Potentie" value={c.paStars} onChange={(v) => updateScouted(c.id, { pa_stars: v })} />
            </div>
            {c.scoutNote && <p className="text-xs text-[var(--text-secondary)]">{c.scoutNote}</p>}
            <textarea
              defaultValue={c.note} placeholder="Eigen notitie" aria-label={`Notitie bij ${c.name}`} rows={2}
              onBlur={(e) => { if (e.target.value !== c.note) { const note = e.target.value; start(() => updateScouted(c.id, { note })); } }}
              className="rounded-md border border-[var(--border)] bg-[var(--page)] px-2 py-1 text-xs"
            />
            <div className="flex items-center gap-3">
              {c.uid != null && <Link href={`/speler/${c.uid}`} className="text-xs text-[var(--accent)] hover:underline">Eerdere rapporten</Link>}
              <span className="ml-auto"><Remove id={c.id} name={c.name} /></span>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

export function Stars({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void | Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-1">
      <span className="text-[var(--text-muted)]">{label}</span>
      <select value={value ?? ""} disabled={pending} onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); start(async () => { await onChange(v); }); }}
        className="rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-1 py-0.5">
        <option value="">?</option>
        {Array.from({ length: 11 }, (_, i) => i / 2).map((v) => <option key={v} value={v}>{nl(v, v % 1 ? 1 : 0)} ★</option>)}
      </select>
    </label>
  );
}

function Remove({ id, name }: { id: string; name: string }) {
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  if (!sure) return <button type="button" className="text-xs text-[var(--text-muted)] hover:text-[var(--critical)]" onClick={() => setSure(true)}>Verwijderen</button>;
  return (
    <span className="text-xs">
      {name} verwijderen?{" "}
      <button type="button" disabled={pending} className="font-semibold text-[var(--critical)]" onClick={() => start(() => deleteScouted(id))}>Ja</button>{" "}
      <button type="button" className="text-[var(--text-secondary)]" onClick={() => setSure(false)}>Nee</button>
    </span>
  );
}
