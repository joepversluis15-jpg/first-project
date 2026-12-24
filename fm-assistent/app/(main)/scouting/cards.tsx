"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { REAL_GAIN, perMillion } from "@/lib/market";
import { money, nl, signed } from "@/lib/format";
import { Icon, Score, button, chip, type IconName } from "../ui";
import { Board } from "./board";
import { Dossier } from "./dossier";
import { EveryRole } from "./every-role";
import { MarketMap } from "./map";
import { Upload, type Key } from "./upload";
import { deleteScouted, restoreScouted, updateScouted, type Saved } from "./actions";
import { TONE, last, type Budget, type CardData, type CardRating, type Fit, type PlanIds, type RoleSpot } from "./types";

type SortKey = "winst" | "koop" | "totaal" | "nu" | "later" | "leeftijd" | "prijs" | "salaris" | "nieuw";
const SORTS: [SortKey, string][] = [
  ["winst", "Meeste winst voor jou"], ["koop", "Meeste winst per miljoen"], ["totaal", "Totaalscore"], ["nu", "Score nu"], ["later", "Score over 3 jaar"], ["leeftijd", "Jongste eerst"], ["prijs", "Goedkoopste eerst"], ["salaris", "Laagste salaris eerst"], ["nieuw", "Laatst bekeken"],
];
type View = "lijst" | "kaart" | "positie";
const VIEWS: [View, string][] = [["lijst", "Lijst"], ["kaart", "Kaart"], ["positie", "Per positie"]];
const PAGE = 25;
/** Hoogste eerst, onbekend onderaan. Twee keer oneindig is gelijk. */
const order = (a: number | null, b: number | null) => (a === b ? 0 : a == null ? -1 : b == null ? 1 : a > b ? 1 : -1);

export function Cards({ keys, cards: all, roles, initialRole, focus, money: budget, plan }: {
  keys: Key[]; cards: CardData[]; roles: RoleSpot[]; initialRole: string; focus: string; money: Budget; plan: PlanIds;
}) {
  const [view, setView] = useState<View>("lijst");
  /** Gekozen speler, en de rol waarop je hem aanklikte. */
  const [picked, setPicked] = useState<{ id: string; role: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [role, setRole] = useState(initialRole);
  const [sort, setSort] = useState<SortKey>("winst");
  const [shortlist, setShortlist] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  /** Net opgeslagen spelers, nieuwste eerst: die staan bovenaan, los van de sortering. */
  const [fresh, setFresh] = useState<Saved[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [undo, setUndo] = useState<{ id: string; name: string }[]>([]);
  /** Spelers waarvan alle rollen uitgeklapt staan. */
  const [wide, setWide] = useState<ReadonlySet<string>>(new Set());
  const unfold = (id: string) => setWide((w) => { const n = new Set(w); if (!n.delete(id)) n.add(id); return n; });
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
        case "koop": return r && perMillion(r.verdict.diff, c.amount);
        case "totaal": return r && r.total;
        case "nu": return r && r.now;
        case "later": return r && r.future;
        case "leeftijd": return c.age == null ? null : -c.age;
        case "prijs": return c.amount == null ? null : -c.amount;
        case "salaris": return c.wageAmount == null ? null : -c.wageAmount;
        case "nieuw": return new Date(c.seen).getTime();
      }
    };
    const rank = (id: string) => { const i = fresh.findIndex((s) => s.id === id); return i < 0 ? fresh.length : i; };
    const ordered = [...list].sort((x, y) => rank(x.c.id) - rank(y.c.id) || order(value(y), value(x)));
    return { fits: ordered.filter((x) => x.r), rest: role ? [] : ordered.filter((x) => !x.r) };
  }, [cards, role, sort, shortlist, fresh]);

  const th = (key: SortKey, text: string, num = true) => (
    <th className={num ? "num" : ""} aria-sort={sort === key ? "other" : undefined}>
      <button type="button" className={sort === key ? "font-semibold text-[var(--text-primary)]" : "hover:text-[var(--text-primary)]"} onClick={() => setSort(key)}>{text}{sort === key && " ▾"}</button>
    </th>
  );
  const recent = undo.at(-1);
  const toast = (recent || failed) && (
    <div role="status" className="card fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-sm">
      <span className={failed ? "text-[var(--critical)]" : ""}>{failed ?? `${recent!.name} verwijderd`}</span>
      {!failed && <button type="button" className={button} onClick={() => restore(recent!)}>Ongedaan maken</button>}
    </div>
  );

  const onSaved = (saved: Saved[]) => {
    setFresh((f) => [...saved, ...f.filter((x) => !saved.some((s) => s.id === x.id))]);
    saved.forEach((s) => hide(s.id, false));
    // Filters en weergave terug, anders kan hij alsnog buiten beeld vallen.
    setView("lijst"); setRole(""); setShortlist(false);
    if (saved[0]) setPicked({ id: saved[0].id, role: "" });
  };
  const header = (
    <>
      <div className="flex flex-wrap items-start gap-3">
        <div className="seg">
          <Link href="/scouting" className={chip(true)}>Gescoute spelers</Link>
          <Link href="/plan" className={chip(false)}>Transferplan</Link>
        </div>
        <div className="min-w-[20rem] flex-1"><Upload keys={keys} onSaved={onSaved} /></div>
      </div>
      {fresh.some((s) => !hidden.has(s.id)) && (
        <div role="status" className="card flex items-start gap-3 px-3 py-1.5 text-xs">
          <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
            <li className="font-semibold">Net opgeslagen</li>
            {fresh.filter((s) => !hidden.has(s.id)).map((s) => {
              const c = cards.find((x) => x.id === s.id), r = c?.ratings[0];
              return (
                <li key={s.id}>
                  <span className="font-medium">{s.name}</span>{" "}
                  {s.own ? <span className="text-[var(--text-secondary)]">speelt al bij jou, zie Selectie</span>
                    : r ? <span className="tabular" style={{ color: TONE[r.verdict.tone] }}>{r.label} {r.starter ? signed(r.verdict.diff) : "vult gat"}</span>
                      : c && <span className="text-[var(--critical)]">geen score: {c.unrated}</span>}
                </li>
              );
            })}
          </ul>
          <button type="button" className="shrink-0 text-[var(--accent)] hover:underline" onClick={() => setFresh([])}>Gewoon sorteren</button>
        </div>
      )}
    </>
  );

  if (!cards.length) return <div className="flex flex-col gap-2">{toast}{header}<p className="py-6 text-sm text-[var(--text-secondary)]">Nog niemand gescout. Maak in FM een screenshot van een spelersprofiel en plak hem hierboven.</p></div>;

  const pick = (id: string, r: string) => {
    setPicked({ id, role: r });
    // Op een smal scherm staat het dossier onder de lijst.
    const box = panel.current?.getBoundingClientRect();
    if (box && box.top > window.innerHeight - 200) panel.current!.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const current = fits.find((x) => x.c.id === picked?.id) ?? fits[0] ?? null;
  const currentRole = !current ? "" : role || (current.c.id === picked?.id && current.c.ratings.some((r) => r.key === picked.role) ? picked.role : current.r!.key);
  const top = Math.max(REAL_GAIN, ...fits.map((x) => Math.abs(x.r!.verdict.diff)));

  return (
    <div className="flex flex-col gap-2">
      {toast}
      {header}
      <Summary cards={cards} roles={roles} budget={budget} onPick={(x) => { setRole(""); setShortlist(false); pick(x.c.id, x.r.key); }} onRole={(k) => { setRole(k); setView("positie"); }} />
      <div className="bar">
        <span className="seg" role="group" aria-label="Weergave">
          {VIEWS.map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} className={chip(view === v)} onClick={() => setView(v)}>{l}</button>)}
        </span>
        <span className="seg" role="group" aria-label="Rol">
          <button type="button" className={chip(!role)} onClick={() => { setRole(""); setLimit(PAGE); }}>Alle</button>
          {roles.map((r) => {
            const n = cards.filter((c) => c.ratings.some((x) => x.key === r.key)).length;
            return <button key={r.key} type="button" title={r.title} className={chip(role === r.key)} onClick={() => { setRole(role === r.key ? "" : r.key); setLimit(PAGE); }}>{r.label} <span className="tabular opacity-60">{n}</span></button>;
          })}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" aria-pressed={shortlist} title="Alleen je shortlist" className={chip(shortlist)} onClick={() => setShortlist(!shortlist)}>★ {cards.filter((c) => c.shortlist).length}</button>
          {view !== "positie" && <select aria-label="Sorteren" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="field w-40 px-1.5 py-1 text-xs">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>}
        </span>
      </div>

      {fits.length === 0 && view !== "positie" && <p className="text-sm text-[var(--text-secondary)]">Geen gescoute spelers met deze filters.</p>}
      <div className={current ? "grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
        <div className="flex min-w-0 flex-col gap-2">
          {view === "lijst" && fits.length > 0 && (
            <section className="card overflow-x-auto px-3 py-1.5">
              <table className="dt table-fixed" style={{ minWidth: "50rem" }}>
                <colgroup>
                  <col style={{ width: "2rem" }} /><col />{["2.8rem", "5.2rem", "3.6rem", "4.1rem", "7.8rem", "8.2rem", "4.4rem"].map((width, i) => <col key={i} style={{ width }} />)}
                </colgroup>
                <thead>
                  <tr>
                    <th><span className="sr-only">Shortlist</span></th><th>Speler</th>{th("leeftijd", "Lft")}<th>Rol</th>{th("nu", "Nu")}{th("later", "3 jaar")}{th("winst", "Winst op jouw speler", false)}{th("prijs", "Prijs")}{th("salaris", "Salaris")}
                  </tr>
                </thead>
                <tbody>
                  {fits.slice(0, limit).map(({ c, r }) => <Row key={c.id} c={c} r={r!} top={top} isNew={fresh.some((s) => s.id === c.id)} on={current?.c.id === c.id} open={wide.has(c.id)} onOpen={() => unfold(c.id)} onPick={() => pick(c.id, r!.key)} />)}
                </tbody>
              </table>
            </section>
          )}
          {view === "lijst" && fits.length > limit && <button type="button" className={`${button} self-start`} onClick={() => setLimit(limit + PAGE)}>Meer tonen ({fits.length - limit})</button>}
          {view === "positie" && <Board roles={role ? roles.filter((r) => r.key === role) : roles} cards={cards.filter((c) => !shortlist || c.shortlist)} selected={current ? { id: current.c.id, role: currentRole } : null} onPick={pick} onMore={setRole} all={!!role} />}
          {((view === "kaart" && fits.length > 0) || (view === "positie" && role && fits.length > 1)) && <MarketMap fits={fits as Fit[]} budget={budget.budget} selected={current?.c.id ?? null} onPick={pick} />}
        </div>
        {current && (
          <div ref={panel} className="min-w-0 scroll-mt-4 lg:sticky lg:top-3 lg:max-h-[calc(100vh/var(--zoom)-1.5rem)] lg:overflow-y-auto [scrollbar-color:rgb(30_34_80/0.25)_transparent] [scrollbar-width:thin]">
            <Dossier key={current.c.id} c={current.c} roleKey={currentRole} onRole={(k) => { if (role) setRole(k); setPicked({ id: current.c.id, role: k }); }} spots={roles} focus={focus} budget={budget} plan={plan} onRemove={() => remove(current.c.id, current.c.name)} />
          </div>
        )}
      </div>

      {rest.length > 0 && (
        <details open>
          <summary className="cursor-pointer text-xs text-[var(--text-secondary)]">{rest.length === 1 ? "1 speler" : `${rest.length} spelers`} zonder score</summary>
          <ul className="mt-2 flex flex-col gap-1 text-xs">
            {rest.map(({ c }) => (
              <li key={c.id}>
                <div className="flex items-center gap-2">
                <button type="button" aria-expanded={wide.has(c.id)} title={`Alle rollen van ${c.name}`} className="flex items-center gap-1 font-medium hover:text-[var(--accent)]" onClick={() => unfold(c.id)}>{c.name} <Chevron open={wide.has(c.id)} /></button>
                <span className="text-[var(--text-muted)]">{[c.age, c.club, c.unrated].filter(Boolean).join(" · ")}</span>
                <button type="button" className="text-[var(--text-muted)] hover:text-[var(--critical)]" aria-label={`${c.name} verwijderen`} onClick={() => remove(c.id, c.name)}>Verwijder</button>
                </div>
                {wide.has(c.id) && <div className="card mt-1 px-3 py-1.5"><EveryRole c={c} wide /></div>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Row({ c, r, top, isNew, on, open, onOpen, onPick }: { c: CardData; r: CardRating; top: number; isNew: boolean; on: boolean; open: boolean; onOpen: () => void; onPick: () => void }) {
  const [pending, start] = useTransition();
  const unknown = <span className="font-normal text-[var(--text-muted)]">onbekend</span>;
  const d = r.verdict.diff;
  return (
    <Fragment>
    <tr className="cursor-pointer" aria-selected={on} onClick={onPick}>
      <td className="!px-1 text-center">
        <button type="button" className="text-[15px] leading-none text-[var(--text-muted)] hover:text-[var(--series-4)]" aria-pressed={c.shortlist} disabled={pending} title={c.shortlist ? "Van shortlist halen" : "Op shortlist zetten"} aria-label={`${c.name} op shortlist`} style={c.shortlist ? { color: "var(--series-4)" } : undefined}
          onClick={(e) => { e.stopPropagation(); start(() => updateScouted(c.id, { shortlist: !c.shortlist })); }}>{c.shortlist ? "★" : "☆"}</button>
      </td>
      <td className="truncate" title={[c.name, c.club].filter(Boolean).join(", ")}>
        <button type="button" className="font-medium" onClick={(e) => { e.stopPropagation(); onPick(); }}>{c.name}</button>
        {isNew && <span className="ml-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[11px] text-white">nieuw</span>}
        {c.inPlan && <span className="ml-1.5 rounded bg-[var(--tint)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]">plan</span>}
        <span className="ml-2 text-xs text-[var(--text-muted)]">{c.club}</span>
      </td>
      <td className="num text-[var(--text-secondary)]">{c.age ?? "–"}</td>
      <td className="!px-1 text-xs">
        <button type="button" aria-expanded={open} title={`Alle rollen van ${c.name}`} className="flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left text-[var(--text-secondary)] hover:bg-[var(--tint)] hover:text-[var(--accent)]" onClick={(e) => { e.stopPropagation(); onOpen(); }}>
          <span className="truncate">{r.label}</span><Chevron open={open} />
        </button>
      </td>
      <td className="num"><Score value={r.now} pct={r.pct} /></td>
      <td className="num">{r.future == null ? <span className="text-[var(--text-muted)]" title="Vul in het dossier zijn sterren in">?</span> : <Score value={r.future} pct={r.futurePct} />}</td>
      <td title={r.starter ? `${r.verdict.label}: ${signed(d)} op ${r.starter}` : r.verdict.label}>
        <span className="flex items-center gap-2">
          <span className="h-1.5 min-w-0 flex-1 rounded-full bg-[var(--track)]"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(3, (Math.abs(d) / top) * 100))}%`, background: TONE[r.verdict.tone] }} /></span>
          <span className="tabular w-8 shrink-0 text-right font-semibold" style={{ color: TONE[r.verdict.tone] }}>{r.starter ? signed(d) : "gat"}</span>
        </span>
      </td>
      <td className="num">{c.price ?? unknown}</td>
      <td className="num">{c.wageAmount != null ? money(c.wageAmount) : unknown}</td>
    </tr>
    {open && <tr><td colSpan={9} className="!bg-[var(--surface-2)] !px-3 !pb-2"><EveryRole c={c} wide /></td></tr>}
    </Fragment>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 12 12" className={`ml-auto size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** Eén regel boven de lijst: wat kun je uitgeven, wie springt eruit, en waar heb je nog weinig keuze. */
function Summary({ cards, roles, budget, onPick, onRole }: { cards: CardData[]; roles: RoleSpot[]; budget: Budget; onPick: (x: Fit) => void; onRole: (key: string) => void }) {
  const all = cards.flatMap((c): Fit[] => c.ratings.slice(0, 1).map((r) => ({ c, r })));
  const best = [...all].sort((x, y) => y.r.verdict.diff - x.r.verdict.diff)[0];
  const deal = all.filter((x) => perMillion(x.r.verdict.diff, x.c.amount) != null).sort((x, y) => order(perMillion(y.r.verdict.diff, y.c.amount), perMillion(x.r.verdict.diff, x.c.amount)))[0];
  const thin = roles.map((r) => ({ r, n: cards.filter((c) => c.ratings.some((x) => x.key === r.key)).length })).sort((x, y) => x.n - y.n)[0];
  const minus = (x: number) => `${x < 0 ? "−" : ""}${money(Math.abs(x))}`;
  const color = (x: number | null) => (x != null && x < 0 ? "var(--critical)" : undefined);
  return (
    <div className="card grid divide-[var(--border)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
      <Fact icon="geld" label="Transferbudget" value={budget.budget == null ? "onbekend" : minus(budget.budget)} color={color(budget.budget)} />
      <Fact icon="groei" label="Salarisruimte per week" value={budget.room == null ? "onbekend" : minus(budget.room)} color={color(budget.room)} />
      {best && best.r.verdict.diff > 0 && <Fact icon="ster" label="Grootste winst" value={last(best.c.name)} note={`${signed(best.r.verdict.diff)} ${best.r.label}`} onClick={() => onPick(best)} />}
      {deal && <Fact icon="zoek" label="Meeste winst per miljoen" value={last(deal.c.name)} note={`${signed(deal.r.verdict.diff)} · ${money(deal.c.amount)}`} onClick={() => onPick(deal)} />}
      {thin && <Fact icon="let" label="Minste keuze" value={thin.r.label} note={`${nl(thin.n)} gescout`} onClick={() => onRole(thin.r.key)} />}
    </div>
  );
}

function Fact({ icon, label, value, note, color, onClick }: { icon: IconName; label: string; value: string; note?: string; color?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-[var(--tint)] text-[var(--accent)]"><Icon name={icon} /></span>
      <span className="min-w-0">
        <span className="eyebrow block truncate">{label}</span>
        <span className="flex items-baseline gap-1.5"><span className="truncate text-[15px] font-semibold leading-tight" style={{ color }}>{value}</span>{note && <span className="tabular shrink-0 text-xs text-[var(--text-muted)]">{note}</span>}</span>
      </span>
    </>
  );
  const cls = "flex min-w-0 items-center gap-2.5 px-3 py-2 text-left";
  return onClick ? <button type="button" className={`${cls} hover:bg-[var(--hover)]`} onClick={onClick}>{inner}</button> : <div className={cls}>{inner}</div>;
}
