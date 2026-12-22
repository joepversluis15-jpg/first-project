"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useTransition } from "react";
import type { Reason } from "@/lib/scoring";
import type { Verdict } from "@/lib/verdict";
import { nl, signed } from "@/lib/format";
import { Reasons, Ring, Score, Swap, button, chip } from "../ui";
import { deleteScouted, restoreScouted, updateScouted } from "./actions";

export type CardRating = {
  key: string; label: string; now: number; low: number; high: number; future: number | null; total: number; pct: number | null; futurePct: number | null; coverage: number;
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

export function Cards({ cards: all, roles, initialRole, focus }: {
  cards: CardData[]; roles: { key: string; label: string; title: string }[]; initialRole: string; focus: string;
}) {
  const [role, setRole] = useState(initialRole);
  const [sort, setSort] = useState<SortKey>("winst");
  const [shortlist, setShortlist] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [undo, setUndo] = useState<{ id: string; name: string }[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [, start] = useTransition();
  const cards = useMemo(() => all.filter((c) => !hidden.has(c.id)), [all, hidden]);

  const hide = (id: string, on: boolean) => setHidden((h) => { const n = new Set(h); if (on) n.add(id); else n.delete(id); return n; });
  // De kaart verdwijnt meteen; mislukt het op de server, dan komt hij terug.
  const remove = (id: string, name: string) => {
    setFailed(null);
    hide(id, true);
    setUndo((u) => [...u, { id, name }]);
    start(async () => {
      const ok = await deleteScouted(id).then((r) => r.ok, () => false);
      if (ok) return;
      hide(id, false);
      setUndo((u) => u.filter((x) => x.id !== id));
      setFailed(`${name} verwijderen is mislukt. Probeer het opnieuw.`);
    });
  };
  const restore = ({ id, name }: { id: string; name: string }) => {
    setUndo((u) => u.filter((x) => x.id !== id));
    start(async () => {
      const ok = await restoreScouted(id).then((r) => r.ok, () => false);
      if (ok) hide(id, false);
      else setFailed(`${name} terugzetten is mislukt.`);
    });
  };
  useEffect(() => {
    if (!undo.length && !failed) return;
    const t = setTimeout(() => { setUndo([]); setFailed(null); }, 10_000);
    return () => clearTimeout(t);
  }, [undo, failed]);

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

  const last = undo.at(-1);
  const toast = (last || failed) && (
    <div role="status" className="card fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-sm">
      <span className={failed ? "text-[var(--critical)]" : ""}>{failed ?? `${last!.name} verwijderd`}</span>
      {!failed && <button type="button" className={button} onClick={() => restore(last!)}>Ongedaan maken</button>}
    </div>
  );

  if (!cards.length) return <>{toast}<p className="py-6 text-sm text-[var(--text-secondary)]">Nog niemand gescout. Maak in FM een screenshot van een spelersprofiel en plak hem hierboven.</p></>;

  return (
    <div className="flex flex-col gap-3">
      {toast}
      <div className="bar">
        <span className="eyebrow">Rol</span>
        <span className="seg">
        <button type="button" className={chip(!role)} onClick={() => { setRole(""); setLimit(PAGE); }}>Alle rollen</button>
        {roles.map((r) => {
          const n = cards.filter((c) => c.ratings.some((x) => x.key === r.key)).length;
          return <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => { setRole(role === r.key ? "" : r.key); setLimit(PAGE); }}>{r.label} <span className="tabular opacity-60">{n}</span></button>;
        })}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" aria-pressed={shortlist} className={chip(shortlist)} onClick={() => setShortlist(!shortlist)}>★ Shortlist {cards.filter((c) => c.shortlist).length}</button>
          <select aria-label="Sorteren" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="field px-1.5 py-1 text-xs">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </span>
      </div>

      {fits.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Geen gescoute spelers met deze filters.</p>}
      {/* Twee losse kolommen: een uitgeklapte kaart laat ernaast geen gat achter. Op een smal scherm één lijst, op volgorde. */}
      <div role="list" className="flex flex-col gap-3 lg:flex-row lg:items-start">
        {[0, 1].map((col) => (
          <div key={col} role="presentation" className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-3">
            {fits.slice(0, limit).map(({ c, r }, i) => i % 2 === col && <PlayerCard key={c.id} order={i} c={c} r={r!} focus={focus} onRemove={() => remove(c.id, c.name)} />)}
          </div>
        ))}
      </div>
      {fits.length > limit && <button type="button" className={`${button} self-start`} onClick={() => setLimit(limit + PAGE)}>Meer tonen ({fits.length - limit})</button>}

      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-[var(--text-secondary)]">{rest.length} spelers zonder score: positie niet in je tactiek, of te weinig attributen bekend</summary>
          <ul className="mt-2 flex flex-col gap-1 text-xs">
            {rest.map(({ c }) => (
              <li key={c.id} className="flex items-center gap-2">
                <span className="font-medium">{c.name}</span>
                <span className="text-[var(--text-muted)]">{[c.age, c.club, c.positions || "positie onbekend"].filter(Boolean).join(" · ")}</span>
                <RemoveButton name={c.name} onClick={() => remove(c.id, c.name)} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function PlayerCard({ c, r, focus, order, onRemove }: { c: CardData; r: CardRating; focus: string; order: number; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const sure = r.high - r.low < 0.6;
  return (
    <div role="listitem" className="card p-4" style={{ order }}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate display text-[21px] font-semibold leading-tight">{c.name}</div>
          <div className="truncate text-xs text-[var(--text-muted)]">{[c.age && `${c.age} jaar`, c.club, c.price].filter(Boolean).join(" · ")}</div>
          <p className="mt-2.5 text-sm">
            <strong style={{ color: TONE[r.verdict.tone] }}>{r.verdict.label}</strong>
            {r.starter && <span className="text-[var(--text-secondary)]"> ten opzichte van {r.starter} ({signed(r.verdict.diff)})</span>}
          </p>
        </div>
        <dl className="flex shrink-0 gap-2">
          <Ring label={`${r.label} nu`} value={r.now} pct={r.pct} />
          <Ring label="Over 3 jr" value={r.future} pct={r.futurePct} hint="Vul de sterren in bij Meer" />
        </dl>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {c.uid != null && <Link className={button} href={`/vergelijk?a=${r.starterUid ?? ""}&b=${c.uid}&rol=${encodeURIComponent(r.key)}`}>Vergelijk</Link>}
        <button type="button" className={button} aria-pressed={c.shortlist} disabled={pending} onClick={() => start(() => updateScouted(c.id, { shortlist: !c.shortlist }))}><Swap on={c.shortlist} a="☆ Shortlist" b="★ Shortlist" /></button>
        <span className="ml-auto flex gap-2">
          <RemoveButton name={c.name} onClick={onRemove} />
          <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}><Swap on={open} a="Meer ▾" b="Minder ▴" /></button>
        </span>
      </div>
      {open && (
        <div className="mt-3 grid gap-4 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
          <div className="tile p-3">
            <h3 className="mb-2 text-xs font-semibold">Waarom deze score als {r.label}</h3>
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
          <div className="tile flex flex-col gap-2 p-3">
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
              className="field px-2 py-1 text-xs"
            />
            {c.uid != null && <Link href={`/speler/${c.uid}`} className="self-start text-xs text-[var(--accent)] hover:underline">Eerdere rapporten</Link>}
          </div>
        </div>
      )}
    </div>
  );
}

export function Stars({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void | Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-1">
      <span className="text-[var(--text-muted)]">{label}</span>
      <select value={value ?? ""} disabled={pending} onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); start(async () => { await onChange(v); }); }}
        className="field px-1 py-0.5">
        <option value="">?</option>
        {Array.from({ length: 11 }, (_, i) => i / 2).map((v) => <option key={v} value={v}>{nl(v, v % 1 ? 1 : 0)} ★</option>)}
      </select>
    </label>
  );
}

/** Eén klik verwijdert; terugzetten kan via de melding onderin. */
function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="btn-danger" aria-label={`${name} verwijderen`} onClick={onClick}>
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8.5h6.8l.6-8.5M6.7 7v3.5M9.3 7v3.5" />
      </svg>
      Verwijder
    </button>
  );
}
