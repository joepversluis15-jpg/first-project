"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { signed } from "@/lib/format";
import type { Mode } from "@/lib/replace";
import { Score, button, chip } from "../ui";
import { Dossier } from "./dossier";
import { EveryRole } from "./every-role";
import { GainMap } from "./map";
import { Needs, RoleHead } from "./needs";
import { Upload, type Key } from "./upload";
import { deleteScouted, restoreScouted, setPlaces, updateScouted, type Saved } from "./actions";
import { MODES, TONE, gain, gainColor, gainOrder, sortScore, pairKey, type CardData, type CardRating, type Fit, type Need, type Pair, type PlanIds, type RoleSpot } from "./types";

type View = "lijst" | "kaart";
const VIEWS: [View, string][] = [["lijst", "Lijst"], ["kaart", "Kaart"]];
const PAGE = 25;
/** Hoogste eerst, onbekend onderaan. Twee keer oneindig is gelijk. */
const order = (a: number | null, b: number | null) => (a === b ? 0 : a == null ? -1 : b == null ? 1 : a > b ? 1 : -1);

/** Iets wat je net weghaalde: hele spelers, of spelers op één plek. */
type Undo = { text: string; ids: string[] } | { text: string; places: Pair[] };
const NONE: ReadonlyMap<string, Pair> = new Map();
const names = (list: { name: string }[]) => (list.length === 1 ? list[0].name : `${list.length} spelers`);
/** Zonder op de server te wachten: weg bij die rol, of weer terug. */
const placed = (cards: CardData[], { places, hidden }: { places: Pair[]; hidden: boolean }) => cards.map((c) => {
  const mine = places.filter((p) => p.id === c.id);
  if (!mine.length) return c;
  const off = (slot: string) => mine.some((p) => p.slot === slot);
  if (!hidden) return { ...c, off: c.off.filter((x) => !off(x.slot)) };
  const ratings = c.ratings.filter((r) => !off(r.slot));
  return { ...c, ratings, off: [...c.off, ...mine.map(({ slot, label }) => ({ slot, label }))], unrated: ratings.length ? c.unrated : `door jou weggehaald bij ${mine.map((p) => p.label).join(", ")}` };
});

export function Cards({ keys, cards: saved, roles: spots, needs, initialRole, focus, plan }: {
  keys: Key[]; cards: CardData[]; roles: RoleSpot[]; needs: Need[]; initialRole: string; focus: string; plan: PlanIds;
}) {
  const [view, setView] = useState<View>("lijst");
  /** Gekozen speler, en de rol waarop je hem aanklikte. */
  const [picked, setPicked] = useState<{ id: string; role: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [role, setRole] = useState(initialRole);
  /** Waarop vergeleken wordt: geldt voor de vervanglijst en voor de kandidaten. */
  const [mode, setMode] = useState<Mode>("samen");
  /** Jongste eerst in plaats van meeste winst. */
  const [young, setYoung] = useState(false);
  const [shortlist, setShortlist] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  /** Net opgeslagen spelers, nieuwste eerst: die staan bovenaan, los van de sortering. */
  const [fresh, setFresh] = useState<Saved[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [undo, setUndo] = useState<Undo[]>([]);
  const [all, place] = useOptimistic(saved, placed);
  /** Spelers waarvan alle rollen uitgeklapt staan. */
  const [wide, setWide] = useState<ReadonlySet<string>>(new Set());
  const unfold = (id: string) => setWide((w) => { const n = new Set(w); if (!n.delete(id)) n.add(id); return n; });
  const [failed, setFailed] = useState<string | null>(null);
  const [, start] = useTransition();
  const cards = useMemo(() => all.filter((c) => !hidden.has(c.id)), [all, hidden]);

  const hide = (ids: string[], on: boolean) => setHidden((h) => { const n = new Set(h); for (const id of ids) if (on) n.add(id); else n.delete(id); return n; });
  // De kaart verdwijnt meteen; mislukt het op de server, dan komt hij terug.
  const remove = (list: { id: string; name: string }[]) => {
    const ids = [...new Set(list.map((x) => x.id))];
    const who = names(ids.map((id) => list.find((x) => x.id === id)!));
    const entry: Undo = { text: `${who} verwijderd`, ids };
    setFailed(null);
    setSelection(null);
    hide(ids, true);
    setUndo((u) => [...u, entry]);
    start(async () => {
      const ok = await deleteScouted(ids).then((r) => r.ok, () => false);
      if (ok) return;
      hide(ids, false);
      setUndo((u) => u.filter((x) => x !== entry));
      setFailed(`${who} verwijderen is mislukt. Probeer het opnieuw.`);
    });
  };
  /** Alleen van deze plek af, of er weer op. Op zijn andere posities blijft hij staan. */
  const move = (places: Pair[], hidden: boolean) => {
    const labels = [...new Set(places.map((p) => p.label))];
    const entry: Undo = { text: `${names(places)} weg bij ${labels.length === 1 ? labels[0] : `${labels.length} rollen`}`, places };
    setFailed(null);
    setSelection(null);
    if (hidden) setUndo((u) => [...u, entry]);
    start(async () => {
      place({ places, hidden });
      const ok = await setPlaces(places.map(({ id, slot }) => ({ id, slot })), hidden).then((r) => r.ok, () => false);
      if (ok) return;
      setUndo((u) => u.filter((x) => x !== entry));
      setFailed(`${names(places)} ${hidden ? "weghalen" : "terugzetten"} is mislukt. Probeer het opnieuw.`);
    });
  };
  const restore = (entry: Undo) => {
    setUndo((u) => u.filter((x) => x !== entry));
    if ("places" in entry) return move(entry.places, false);
    start(async () => {
      const ok = await restoreScouted(entry.ids).then((r) => r.ok, () => false);
      if (ok) hide(entry.ids, false);
      else setFailed("Terugzetten is mislukt.");
    });
  };

  // Een selectie hoort bij wat je nu ziet: andere rol, weergave of shortlist en hij is leeg.
  const scope = `${view}|${role}|${shortlist}`;
  const [selection, setSelection] = useState<{ scope: string; map: ReadonlyMap<string, Pair> } | null>(null);
  const chosen = selection?.scope === scope ? selection.map : NONE;
  const lastTick = useRef<string | null>(null);
  /** Aan- of uitvinken; met shift alles tussen het vorige vinkje en dit. */
  const tick = (list: Pair[], pair: Pair, shift: boolean) => {
    const key = pairKey(pair), on = !chosen.has(key), map = new Map(chosen);
    const from = shift ? list.findIndex((p) => pairKey(p) === lastTick.current) : -1, to = list.findIndex((p) => pairKey(p) === key);
    for (const p of from < 0 ? [pair] : list.slice(Math.min(from, to), Math.max(from, to) + 1)) if (on) map.set(pairKey(p), p); else map.delete(pairKey(p));
    lastTick.current = key;
    setSelection({ scope, map });
  };
  useEffect(() => {
    if (!undo.length && !failed) return;
    const t = setTimeout(() => { setUndo([]); setFailed(null); }, 10_000);
    return () => clearTimeout(t);
  }, [undo, failed]);

  const { fits, rest } = useMemo(() => {
    const best = (c: CardData) => [...c.ratings].sort((p, q) => gainOrder(q, mode) - gainOrder(p, mode))[0];
    const list = cards.filter((c) => !shortlist || c.shortlist).map((c) => ({ c, r: (role ? c.ratings.find((x) => x.key === role) : best(c)) ?? null }));
    const value = ({ c, r }: (typeof list)[number]): number | null => (young ? (c.age == null ? null : -c.age) : r && sortScore(r, mode));
    const rank = (id: string) => { const i = fresh.findIndex((s) => s.id === id); return i < 0 ? fresh.length : i; };
    const ordered = [...list].sort((x, y) => rank(x.c.id) - rank(y.c.id) || order(value(y), value(x)));
    return { fits: ordered.filter((x) => x.r), rest: role ? [] : ordered.filter((x) => !x.r) };
  }, [cards, role, mode, young, shortlist, fresh]);

  const recent = undo.at(-1);
  const toast = (recent || failed) && !chosen.size && (
    <div role="status" className="card fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 py-2 pl-4 pr-2 text-sm">
      <span className={failed ? "text-[var(--critical)]" : ""}>{failed ?? recent!.text}</span>
      {!failed && <button type="button" className={button} onClick={() => restore(recent!)}>Ongedaan maken</button>}
    </div>
  );

  const onSaved = (saved: Saved[]) => {
    setFresh((f) => [...saved, ...f.filter((x) => !saved.some((s) => s.id === x.id))]);
    hide(saved.map((s) => s.id), false);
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

  const pick = (id: string, r: string) => {
    setPicked({ id, role: r });
    // Op een smal scherm staat het dossier onder de lijst.
    const box = panel.current?.getBoundingClientRect();
    if (box && box.top > window.innerHeight - 200) panel.current!.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const current = fits.find((x) => x.c.id === picked?.id) ?? fits[0] ?? null;
  const currentRole = !current ? "" : role || (current.c.id === picked?.id && current.c.ratings.some((r) => r.key === picked.role) ? picked.role : current.r!.key);
  const shown = fits.slice(0, limit).map(({ c, r }): Pair => ({ id: c.id, name: c.name, slot: r!.slot, label: r!.label }));
  // Tellingen volgen de shortlist: het getal op de knop is wat je ziet als je klikt.
  const listed = cards.filter((c) => !shortlist || c.shortlist);
  const filter = (k: string) => { setRole(k); setLimit(PAGE); };
  const every = shown.length > 0 && shown.every((p) => chosen.has(pairKey(p)));
  const roleSpot = spots.find((r) => r.key === role) ?? null;
  const head = (on: boolean) => (on ? "font-semibold text-[var(--text-primary)]" : "hover:text-[var(--text-primary)]");
  const marked = [...chosen.values()], places = [...new Set(marked.map((p) => p.label))];

  return (
    <div className="flex flex-col gap-2">
      {toast}
      {marked.length > 0 && (
        <div role="region" aria-label="Selectie" className="card fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 py-2 pl-4 pr-2 text-sm">
          <span className="mr-1 whitespace-nowrap"><strong className="tabular">{marked.length}</strong> geselecteerd</span>
          <button type="button" className={button} title="Op hun andere posities blijven ze staan" onClick={() => move(marked, true)}>{places.length === 1 ? `Weg bij ${places[0]}` : "Weg bij de getoonde rol"}</button>
          <button type="button" className={`${button} !text-[var(--critical)]`} title="Uit je hele scoutinglijst" onClick={() => remove(marked)}>Helemaal verwijderen</button>
          <button type="button" className="px-2 text-xs text-[var(--text-secondary)] hover:underline" onClick={() => setSelection(null)}>Wis selectie</button>
        </div>
      )}
      {header}
      <div className="bar">
        <span className="seg" role="group" aria-label="Weergave">
          {VIEWS.map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} className={chip(view === v)} onClick={() => setView(v)}>{l}</button>)}
        </span>
        <span className="seg" role="group" aria-label="Beste voor je team">
          {MODES.map(([m, l]) => <button key={m} type="button" aria-pressed={mode === m && !young} title={m === "samen" ? `Weegt nu en later volgens je focus (${focus})` : undefined} className={chip(mode === m && !young)} onClick={() => { setMode(m); setYoung(false); }}>{l}</button>)}
        </span>
        <span className="seg" role="group" aria-label="Filter op positie">
          {[{ key: "", label: "Alle", title: "Alle posities", n: listed.filter((c) => c.ratings.length).length }, ...spots.map((r) => ({ ...r, n: listed.filter((c) => c.ratings.some((x) => x.key === r.key)).length }))].map((r) => (
            <button key={r.key} type="button" aria-pressed={role === r.key} title={`${r.title}: ${r.n} spelers`} className={chip(role === r.key)} onClick={() => filter(r.key === role ? "" : r.key)}>
              {r.label}<span className="tabular text-[11px] font-normal text-[var(--text-muted)]">{r.n}</span>
            </button>
          ))}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" aria-pressed={shortlist} title="Alleen je shortlist" className={chip(shortlist)} onClick={() => setShortlist(!shortlist)}>★ {cards.filter((c) => c.shortlist).length}</button>
        </span>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[15.5rem_minmax(0,1fr)_20rem]">
        <Needs needs={needs} mode={mode} role={role} counts={Object.fromEntries(spots.map((r) => [r.key, cards.filter((c) => c.ratings.some((x) => x.key === r.key)).length]))} onRole={filter} />
        <div className="flex min-w-0 flex-col gap-2">
          {roleSpot && <RoleHead spot={roleSpot} needs={needs} />}
          {fits.length === 0 && <p className="text-sm text-[var(--text-secondary)]">{!cards.length ? "Nog niemand gescout. Maak in FM een screenshot van een spelersprofiel en plak hem hierboven." : `Geen gescoute spelers ${role ? "voor deze positie" : "met deze filters"}.`}</p>}
          {view === "lijst" && fits.length > 0 && (
            <section className="card overflow-x-auto px-3 py-1.5">
              <table className="dt table-fixed" style={{ minWidth: "34rem" }}>
                <colgroup>
                  <col style={{ width: "1.8rem" }} /><col style={{ width: "2rem" }} /><col />{["2.8rem", "6.4rem", "5.8rem", "5.8rem"].map((width, i) => <col key={i} style={{ width }} />)}
                </colgroup>
                <thead>
                  <tr>
                    <th className="!px-1 text-center"><input type="checkbox" className="align-middle accent-[var(--accent-fill)]" aria-label="Alles selecteren" title="Alles in beeld selecteren" checked={every} onChange={() => setSelection(every ? null : { scope, map: new Map(shown.map((p) => [pairKey(p), p])) })} /></th>
                    <th><span className="sr-only">Shortlist</span></th><th>Speler</th><th className="num"><button type="button" aria-pressed={young} title="Jongste eerst" className={head(young)} onClick={() => setYoung(!young)}>Lft{young && " ▾"}</button></th><th title="Alle posities die hij in jouw tactiek kan spelen. De score hoort bij de vette.">Positie</th>
                    <th className="num"><button type="button" title="Score nu, en het verschil met jouw speler" className={head(!young && mode === "nu")} onClick={() => { setMode("nu"); setYoung(false); }}>Nu{!young && mode === "nu" && " ▾"}</button></th>
                    <th className="num"><button type="button" title="Score over 3 jaar, en het verschil met wie daar dan staat" className={head(!young && mode === "later")} onClick={() => { setMode("later"); setYoung(false); }}>Over 3 jaar{!young && mode === "later" && " ▾"}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {fits.slice(0, limit).map(({ c, r }, i) => <Row key={c.id} c={c} r={r!} strict={!!role} ticked={chosen.has(pairKey(shown[i]))} onTick={(shift) => tick(shown, shown[i], shift)} isNew={fresh.some((s) => s.id === c.id)} on={current?.c.id === c.id} open={wide.has(c.id)} onOpen={() => unfold(c.id)} onPick={() => pick(c.id, r!.key)} />)}
                </tbody>
              </table>
            </section>
          )}
          {view === "lijst" && fits.length > limit && <button type="button" className={`${button} self-start`} onClick={() => setLimit(limit + PAGE)}>Meer tonen ({fits.length - limit})</button>}
          {view === "kaart" && fits.length > 0 && <GainMap fits={fits as Fit[]} selected={current?.c.id ?? null} onPick={pick} />}
        </div>
        {current && (
          <div ref={panel} className="min-w-0 scroll-mt-4 lg:sticky lg:top-3 lg:max-h-[calc(100vh/var(--zoom)-1.5rem)] lg:overflow-y-auto [scrollbar-color:rgb(30_34_80/0.25)_transparent] [scrollbar-width:thin]">
            <Dossier key={current.c.id} c={current.c} roleKey={currentRole} onRole={(k) => { if (role) setRole(k); setPicked({ id: current.c.id, role: k }); }} spots={spots} focus={focus} plan={plan} onRemove={() => remove([current.c])} onPlace={move} />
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
                <button type="button" className="text-[var(--text-muted)] hover:text-[var(--critical)]" aria-label={`${c.name} verwijderen`} onClick={() => remove([c])}>Verwijder</button>
                {c.off.map((x) => <button key={x.slot} type="button" className="text-[var(--accent)] hover:underline" onClick={() => move([{ id: c.id, name: c.name, ...x }], false)}>Terug bij {x.label}</button>)}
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

function Row({ c, r, isNew, on, open, strict, ticked, onTick, onOpen, onPick }: { c: CardData; r: CardRating; /** er is op een rol gefilterd */ strict: boolean; ticked: boolean; onTick: (shift: boolean) => void; isNew: boolean; on: boolean; open: boolean; onOpen: () => void; onPick: () => void }) {
  const [pending, start] = useTransition();
  return (
    <Fragment>
    <tr className="cursor-pointer" aria-selected={on} onClick={onPick}>
      <td className="!px-1 text-center" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="align-middle accent-[var(--accent-fill)]" aria-label={`${c.name} selecteren`} checked={ticked} onChange={(e) => onTick((e.nativeEvent as MouseEvent).shiftKey)} />
      </td>
      <td className="!px-1 text-center">
        <button type="button" className="text-[15px] leading-none text-[var(--text-muted)] hover:text-[var(--series-4)]" aria-pressed={c.shortlist} disabled={pending} title={c.shortlist ? "Van shortlist halen" : "Op shortlist zetten"} aria-label={`${c.name} op shortlist`} style={c.shortlist ? { color: "var(--series-4)" } : undefined}
          onClick={(e) => { e.stopPropagation(); start(() => updateScouted(c.id, { shortlist: !c.shortlist })); }}>{c.shortlist ? "★" : "☆"}</button>
      </td>
      <td className="truncate" title={[c.name, c.club].filter(Boolean).join(", ")}>
        <button type="button" className="font-medium" onClick={(e) => { e.stopPropagation(); onPick(); }}>{c.name}</button>
        {isNew && <span className="ml-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[11px] text-white">nieuw</span>}
        {c.inPlan && <span className="ml-1.5 rounded bg-[var(--tint)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]">plan</span>}
        {strict && r.missing
          ? <span className="ml-2 text-xs text-[var(--critical)]" title={`${r.missing} staat niet bij zijn posities`}>geen {r.missing}</span>
          : <span className="ml-2 text-xs text-[var(--text-muted)]">{c.club}</span>}
      </td>
      <td className="num text-[var(--text-secondary)]">{c.age ?? "–"}</td>
      <td className="!px-1 text-xs">
        <button type="button" aria-expanded={open} title={`Alle rollen van ${c.name}`} className="flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left text-[var(--text-secondary)] hover:bg-[var(--tint)] hover:text-[var(--accent)]" onClick={(e) => { e.stopPropagation(); onOpen(); }}>
          <span className="truncate" title={c.ratings.map((x) => x.label).join(", ")}><strong className="font-semibold text-[var(--text-primary)]">{r.label}</strong>{c.ratings.filter((x) => x.key !== r.key).map((x) => `, ${x.label}`)}</span><Chevron open={open} />
        </button>
      </td>
      <td className="num"><Score value={r.now} pct={r.pct} /><Gain r={r} mode="nu" /></td>
      <td className="num">{r.future == null ? <span className="text-[var(--text-muted)]" title="Vul in het dossier zijn sterren in">?</span> : <><Score value={r.future} pct={r.futurePct} /><Gain r={r} mode="later" /></>}</td>
    </tr>
    {open && <tr><td colSpan={7} className="!bg-[var(--surface-2)] !px-3 !pb-2"><EveryRole c={c} wide /></td></tr>}
    </Fragment>
  );
}

/** Verschil met jouw speler, klein naast de score. */
function Gain({ r, mode }: { r: CardRating; mode: Mode }) {
  const d = gain(r, mode);
  return <span className="ml-1.5 inline-block w-7 text-right text-xs font-medium" style={{ color: gainColor(d ?? 1) }}>{d == null ? "gat" : signed(d)}</span>;
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 12 12" className={`ml-auto size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

