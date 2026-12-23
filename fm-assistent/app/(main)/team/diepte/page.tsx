import Link from "next/link";
import { activeSave, analyze, pctOn, type Analysis, type Player, type SlotComparison } from "@/lib/fm";
import { bestEleven, eligibleFamiliarity, ownScore, retrainScore, MIN_FAMILIARITY, RETRAIN_MAX_AGE } from "@/lib/scoring";
import { busiest, byLoss, injuryTest, places, seasonEnd, type Cover } from "@/lib/depth";
import { nl, shortDate } from "@/lib/format";
import { Card, Score, Stats, chip, pctColor } from "../../ui";
import { Pitch, lastName, type Tile } from "../pitch";
import { TeamTabs } from "../tabs";

// Een scoreverschil onder 0,3 is ruis; bij een spits is dat ongeveer één doelpunt per seizoen.
const SMALL = 1, BIG = 3;
const tone = (loss: number | null) => (loss == null || loss >= BIG ? "var(--critical)" : loss >= SMALL ? "var(--series-4)" : "var(--good)");
const cost = (loss: number | null) => (loss == null ? "leeg" : loss < 0.05 ? "0" : `−${nl(loss, 1)}`);

export default async function DieptePage({ searchParams }: PageProps<"/team/diepte">) {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const sp = await searchParams;
  const next = sp.wanneer === "volgend";
  const end = seasonEnd(save.in_game_date ?? new Date().toISOString().slice(0, 10));
  const stays = (p: Player) => !p.contract_end || p.contract_end > end;
  const players = next ? [...a.squad.filter((p) => !p.on_loan && stays(p)), ...a.loanedOut.filter(stays)] : a.squad;
  const base = next ? bestEleven(players, a.plekken, ownScore, places(a.own.xi)) : a.own.xi;
  const covers = injuryTest(players, a.plekken, ownScore, base);
  const ranked = [...covers].sort(byLoss);
  const selected = covers.find((c) => String(a.plekken[c.index].n) === sp.plek) ?? null;

  const href = (q: { next?: boolean; plek?: number | null }) => {
    const u = new URLSearchParams();
    if (q.next ?? next) u.set("wanneer", "volgend");
    const plek = q.plek === undefined ? (selected ? a.plekken[selected.index].n : null) : q.plek;
    if (plek != null) u.set("plek", String(plek));
    return `/team/diepte${u.size ? `?${u}` : ""}`;
  };

  // Volgend seizoen: wie vertrekt er die nu in je beste elf staat of als eerste invalt?
  const gone = next ? leaving(a, players) : [];
  const worst = ranked[0];
  const busy = busiest(covers);
  const ready = covers.filter((c) => c.incoming && c.loss != null && c.incoming.score >= a.comparisons[c.incoming.index].p25).length;
  const tiles = new Map(covers.map((c): [number, Tile] => [a.plekken[c.index].n, {
    name: c.starter ? lastName(c.starter.name) : "niemand", big: c.starter ? cost(c.loss) : "leeg", tone: tone(c.loss),
    foot: !c.starter ? undefined : c.incoming && c.loss != null ? `erin: ${lastName(c.incoming.player.name)}` : "geen vervanger",
  }]));

  return (
    <div className="flex flex-col gap-2">
      <TeamTabs on="diepte" />
      <Stats
        items={[
          { icon: "let", label: "Kwetsbaarste plek", value: a.plekken[worst.index].label, note: !worst.starter ? "hier staat nu niemand" : worst.loss == null ? `zonder ${worst.starter.name} blijft een plek leeg` : `zonder ${worst.starter.name}: ${cost(worst.loss)} goals per seizoen` },
          { icon: "schild", label: "Invallers op niveau", value: <>{ready} <span className="text-base font-normal text-[var(--text-secondary)]">van {covers.length}</span></>, note: "beter dan de zwakste 25% basisspelers in je competitie" },
          { icon: "selectie", label: "Drukste reserve", value: busy && busy.count > 1 ? lastName(busy.player.name) : "Goed verdeeld", note: busy && busy.count > 1 ? `valt in bij ${busy.count} verschillende blessures` : "elke reserve dekt één plek" },
        ]}
      />
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <section className="flex flex-col gap-2 lg:col-span-3">
          <span className="seg self-start">
            <Link scroll={false} href={href({ next: false })} className={chip(!next)}>Nu</Link>
            <Link scroll={false} href={href({ next: true })} className={chip(next)}>Volgend seizoen</Link>
          </span>
          <Pitch comparisons={a.comparisons} xi={base} phase="met" selected={selected ? a.plekken[selected.index].n : null} better={new Map()} tiles={tiles} href={(n) => href({ plek: n })} />
          {gone.length > 0 && (
            <p className="tile px-3 py-2 text-sm">
              <span className="text-[var(--text-secondary)]">Deze spelers vertrekken:</span>{" "}
              {gone.map(({ p, role }, i) => <span key={p.uid}>{i > 0 && ", "}<Link href={`/speler/${p.uid}`} className="font-medium hover:underline">{p.name}</Link> <span className="text-xs text-[var(--text-muted)]">({role}, {p.on_loan ? "huur" : "contract loopt af"})</span></span>)}.
            </p>
          )}
          <p className="text-xs text-[var(--text-muted)]">
            Het getal is wat je per seizoen aan doelsaldo verliest als deze speler uit je beste elf wegvalt en je de rest zo goed mogelijk opstelt.{" "}
            <span style={{ color: tone(0) }}>Groen</span> is minder dan {SMALL}, <span style={{ color: tone(SMALL) }}>geel</span> tot {BIG}, <span style={{ color: tone(BIG) }}>rood</span> meer.
            {next && ` Volgend seizoen: zonder huurlingen en contracten die uiterlijk ${shortDate(end)} aflopen, met wie terugkomt van verhuur. Scores zijn die van nu.`}
          </p>
        </section>
        <div className="lg:col-span-2">
          {selected
            ? <SpotDepth a={a} c={selected} covers={covers} players={players} close={href({ plek: null })} />
            : <Ranking a={a} ranked={ranked} href={(n) => href({ plek: n })} />}
        </div>
      </div>
    </div>
  );
}

function leaving(a: Analysis, players: Player[]): { p: Player; role: string }[] {
  const stays = new Set(players.map((p) => p.uid));
  const out = new Map<number, { p: Player; role: string }>();
  for (const x of a.own.xi) if (x.player && !stays.has(x.player.uid)) out.set(x.player.uid, { p: x.player, role: "basis" });
  for (const { incoming } of injuryTest(a.squad, a.plekken, ownScore, a.own.xi)) {
    if (incoming && !stays.has(incoming.player.uid) && !out.has(incoming.player.uid)) out.set(incoming.player.uid, { p: incoming.player, role: "invaller" });
  }
  return [...out.values()];
}

/** Alle plekken onder elkaar, duurste blessure bovenaan. */
function Ranking({ a, ranked, href }: { a: Analysis; ranked: Cover<Player>[]; href: (n: number) => string }) {
  const max = Math.max(BIG, ...ranked.map((c) => c.loss ?? 0));
  return (
    <Card title="Wat een blessure kost" sub="Doelsaldo per seizoen. Klik op een plek om te zien wie er klaarstaat.">
      <ul className="flex flex-col gap-1.5">
        {ranked.map((c) => {
          const plek = a.plekken[c.index];
          return (
            <li key={plek.n}>
              <Link href={href(plek.n)} scroll={false} className="tile grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-x-3 px-3 py-1.5">
                <span className="display text-[17px] font-semibold leading-tight">{plek.label}</span>
                <span className="min-w-0">
                  <span className="block truncate text-xs">
                    {!c.starter ? "Niemand kent deze positie" : <>{lastName(c.starter.name)} <span className="text-[var(--text-muted)]">→ {c.incoming && c.loss != null ? lastName(c.incoming.player.name) : "geen vervanger"}{c.moves.length > 0 && c.loss != null ? " en schuiven" : ""}</span></>}
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-[var(--track)]">
                    <span className="block h-full rounded-full" style={{ width: `${c.loss == null ? 100 : (c.loss / max) * 100}%`, background: tone(c.loss) }} />
                  </span>
                </span>
                <span className="display tabular text-right text-[19px] font-semibold" style={{ color: tone(c.loss) }}>{cost(c.loss)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Eén plek: wat er gebeurt als de basisspeler uitvalt, en iedereen die er kan spelen op één schaal. */
function SpotDepth({ a, c, covers, players, close }: { a: Analysis; c: Cover<Player>; covers: Cover<Player>[]; players: Player[]; close: string }) {
  const plek = a.plekken[c.index];
  const comparison = a.comparisons[c.index];
  const label = (i: number) => a.plekken[i].label;
  const starts = new Map(covers.flatMap((x) => (x.starter ? [[x.starter.uid, x.index] as const] : [])));
  const list = players
    .filter((p) => eligibleFamiliarity(p.positions, plek.slot) >= MIN_FAMILIARITY)
    .flatMap((p) => { const s = ownScore(p, plek); return s == null ? [] : [{ p, s }]; })
    .sort((x, y) => Number(y.p.uid === c.starter?.uid) - Number(x.p.uid === c.starter?.uid) || y.s - x.s)
    .slice(0, 7);
  // Omscholen is pas een idee als hij jong genoeg is en de positie al een beetje kent (5+), niet in de elf staat en duidelijk beter wordt dan de beste vrije reserve hier.
  const free = Math.max(0, ...list.filter((x) => !starts.has(x.p.uid)).map((x) => x.s));
  const retrain = players
    .filter((p) => !starts.has(p.uid) && !p.on_loan && (p.age ?? 99) <= RETRAIN_MAX_AGE)
    .flatMap((p) => { const r = retrainScore(p, plek); return r && r.familiarity >= 5 && r.score > free + 0.3 ? [{ p, ...r }] : []; })
    .sort((x, y) => y.score - x.score)[0];
  return (
    <Card title={`Diepte ${plek.label}`} right={<Link href={close} scroll={false} className="text-xs text-[var(--accent)] hover:underline">Alle plekken</Link>}>
      <div className="tile flex items-center gap-3 px-3 py-2.5" style={{ boxShadow: `inset 3px 0 0 ${tone(c.loss)}` }}>
        <p className="min-w-0 flex-1 text-sm">
          {!c.starter ? "Niemand kent deze positie goed genoeg." : c.loss == null || !c.incoming ? <>Valt <strong>{c.starter.name}</strong> uit, dan blijft er een plek leeg: niemand anders kent die positie.</> : (
            <>
              Valt <strong>{c.starter.name}</strong> uit, dan komt <strong>{c.incoming.player.name}</strong> erin{c.incoming.index !== c.index ? ` als ${label(c.incoming.index)}` : ""}.
              {c.moves.map((m) => <span key={m.player.uid}> {m.player.name} schuift van {label(m.from)} naar {label(m.to)}.</span>)}
            </>
          )}
        </p>
        <span className="shrink-0 text-right">
          <span className="display tabular block text-[28px] font-semibold leading-none" style={{ color: tone(c.loss) }}>{cost(c.loss)}</span>
          {c.loss != null && <span className="text-[11px] text-[var(--text-muted)]">goals per seizoen</span>}
        </span>
      </div>
      {list.length > 0 && <Ladder list={list} c={comparison} note={(uid) => (uid === c.starter?.uid ? "basis" : starts.has(uid) ? `basis als ${label(starts.get(uid)!)}` : null)} />}
      {retrain && (
        <p className="mt-3 text-xs text-[var(--text-secondary)]">
          Idee: <Link href={`/speler/${retrain.p.uid}`} className="font-medium text-[var(--text-primary)] hover:underline">{retrain.p.name}</Link> omscholen. Kent de positie nog niet ({retrain.familiarity} van 20), maar zou {nl(retrain.score, 1)} scoren als hij haar leert. Hij is {retrain.p.age}: {(retrain.p.age ?? 0) <= 19 ? "op die leeftijd gaat dat vlot" : "tot 19 jaar gaat dat vlot, daarna steeds trager"}.
        </p>
      )}
      <Link href={`/scouting?rol=${encodeURIComponent(a.roles.find((r) => r.plekken.includes(plek))!.key)}`} className="btn-primary mt-3">Gescoute spelers voor deze plek</Link>
    </Card>
  );
}

/** Iedereen op dezelfde schaal, met de middenmoot van de competitie als band erachter. */
function Ladder({ list, c, note }: { list: { p: Player; s: number }[]; c: SlotComparison; note: (uid: number) => string | null }) {
  const lo = Math.floor(Math.min(c.p25, ...list.map((x) => x.s)) - 0.3), hi = Math.ceil(Math.max(c.p75, ...list.map((x) => x.s)) + 0.3);
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const row = "grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_3rem] items-center gap-3";
  return (
    <div className="mt-3">
      <ul>
        {list.map(({ p, s }) => {
          const pct = pctOn(c, s), tag = note(p.uid);
          return (
            <li key={p.uid} className={row}>
              <span className="min-w-0 py-1.5 leading-tight">
                <Link href={`/speler/${p.uid}`} className="block truncate text-sm font-medium hover:text-[var(--accent)] hover:underline">{p.name}</Link>
                <span className={`block truncate text-[11px] ${tag ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}`}>{tag ?? `${p.age} jaar${p.on_loan ? ", huur" : ""}`}</span>
              </span>
              <span className="relative h-full min-h-10">
                <span className="absolute inset-y-0 bg-[var(--track)]" style={{ left: at(c.p25), width: `${((c.p75 - c.p25) / (hi - lo)) * 100}%` }} />
                <span className="absolute inset-y-0 w-px bg-[var(--track-line)]" style={{ left: at(c.median) }} />
                <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--grid)]" />
                <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface-1)]" style={{ left: at(s), background: pctColor(pct) }} />
              </span>
              <span className="text-right"><Score value={s} pct={pct} /></span>
            </li>
          );
        })}
      </ul>
      <div className={`${row} tabular mt-1 text-[11px] text-[var(--text-muted)]`} aria-hidden="true"><span /><span className="flex justify-between"><span>{lo}</span><span>{hi}</span></span><span /></div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">Lichte band: de middelste helft van de basisspelers in je competitie. Streep: de middelste ({nl(c.median, 1)}).</p>
    </div>
  );
}
