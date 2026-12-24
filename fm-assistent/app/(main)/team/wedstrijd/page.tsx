import Link from "next/link";
import { activeSave, analyze, competitionName, goalsOn, type Analysis, type Player } from "@/lib/fm";
import { MIN_FAMILIARITY, bestEleven, eligibleFamiliarity, ownScore, type XiSlot } from "@/lib/scoring";
import { injuryTest, places } from "@/lib/depth";
import { absentees, changes, crossed, daysBetween, speedLost, todayScore, upcoming, type Absent, type Fixture } from "@/lib/matchday";
import { nl, pct10k, shortDate } from "@/lib/format";
import { Card, Stats, chip } from "../../ui";
import { Pitch, lastName, type Phase, type Tile } from "../pitch";
import { TeamTabs } from "../tabs";

// Zoveel scorepunten onder zijn fitte niveau. Een verschil onder 0,3 is ruis.
const tone = (loss: number) => (loss >= 0.8 ? "var(--critical)" : loss >= 0.3 ? "var(--series-4)" : "var(--good)");
const MATCHES = 38;

export default async function WedstrijdPage({ searchParams }: PageProps<"/team/wedstrijd">) {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const sp = await searchParams;
  const today = save.in_game_date ?? new Date().toISOString().slice(0, 10);
  const phase: Phase = sp.fase === "zonder" ? "zonder" : "met";
  const [match, ...later] = upcoming(a.matchday, today);
  const absent = absentees(a.matchday, match ?? null, today);
  const gone = new Set(absent.filter((x) => x.certain).map((x) => x.uid));
  const inSquad = new Set(a.squad.map((p) => p.uid));
  const rest = new Set(String(sp.rust ?? "").split(",").map(Number).filter((n) => inSquad.has(n)));
  const mine = a.lineup && sp.elf === "jouw";

  const available = a.squad.filter((p) => !gone.has(p.uid) && !rest.has(p.uid));
  const base = a.lineup ?? a.own.xi;
  const best = bestEleven(available, a.plekken, todayScore, places(base));
  const xi: XiSlot<Player>[] = mine
    ? base.map((x, i) => ({ ...x, score: x.player ? todayScore(x.player, a.plekken[i]) : null }))
    : best;
  const swaps = changes(base, best);
  const loss = xi.map((x, i) => (x.player && x.score != null ? Math.max(0, (ownScore(x.player, a.plekken[i]) ?? 0) - x.score) : 0));
  const tiredCost = loss.reduce((s, l, i) => s + goalsOn(a.plekken[i], l), 0) / MATCHES;
  const selected = a.plekken.findIndex((p) => String(p.n) === sp.plek);

  const href = (q: { elf?: "jouw" | "beste"; fase?: Phase; plek?: number | null; rust?: Set<number> }) => {
    const u = new URLSearchParams();
    if ((q.elf ?? (mine ? "jouw" : "beste")) === "jouw") u.set("elf", "jouw");
    if ((q.fase ?? phase) === "zonder") u.set("fase", "zonder");
    const plek = q.plek === undefined ? a.plekken[selected]?.n : q.plek;
    if (plek != null) u.set("plek", String(plek));
    const r = q.rust ?? rest;
    if (r.size) u.set("rust", [...r].join(","));
    return `/team/wedstrijd${u.size ? `?${u}` : ""}`;
  };
  const toggle = (uid: number) => {
    const r = new Set(rest);
    if (!r.delete(uid)) r.add(uid);
    return href({ rust: r });
  };

  const tiles = new Map(xi.map((x, i): [number, Tile] => [a.plekken[i].n, {
    name: x.player ? lastName(x.player.name) : "niemand", big: x.score != null ? nl(x.score, 1) : "–",
    tone: !x.player || gone.has(x.player.uid) ? "var(--critical)" : tone(loss[i]),
    foot: !x.player ? undefined : gone.has(x.player.uid) ? "kan niet spelen" : `${pct10k(x.player.condition)} · ritme ${pct10k(x.player.sharpness)}`,
  }]));
  const days = match ? daysBetween(today, match.date) : null;
  const wrong = crossed(a.plekken);
  const count = swaps.ins.length;

  return (
    <div className="flex flex-col gap-2">
      <TeamTabs on="wedstrijd" />
      <Stats
        items={[
          { icon: "beker", label: match ? `Volgende wedstrijd, ${when(days!)}` : "Volgende wedstrijd", value: match ? <span className="text-[17px]">{match.opponent}</span> : "Onbekend", note: match ? where(match) : a.matchday?.fixtures ? "geen wedstrijd meer gepland" : "klik op Sync om je programma te lezen" },
          { icon: "selectie", label: a.lineup ? "Wissels tegenover je opstelling" : "Wissels tegenover je beste elf", value: count === 0 ? "Geen" : count, note: count ? "staan hiernaast" : swaps.moves.length ? "alleen spelers van plek laten wisselen" : "laat dit elftal staan" },
          { icon: "let", label: "Vermoeidheid en ritme kosten", value: <>{nl(tiredCost, 2)} <span className="text-base font-normal text-[var(--text-secondary)]">goals</span></>, note: "deze wedstrijd, ruwe schatting" },
        ]}
      />
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <section className="flex flex-col gap-2 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="seg">
              <Link scroll={false} href={href({ elf: "beste" })} className={chip(!mine)}>Beste elf vandaag</Link>
              {a.lineup && <Link scroll={false} href={href({ elf: "jouw" })} className={chip(!!mine)}>Jouw opstelling</Link>}
            </span>
            <span className="seg">
              <Link scroll={false} href={href({ fase: "met" })} className={chip(phase === "met")}>Met bal</Link>
              <Link scroll={false} href={href({ fase: "zonder" })} className={chip(phase === "zonder")}>Zonder bal</Link>
            </span>
          </div>
          <Pitch comparisons={a.comparisons} xi={xi} phase={phase} selected={a.plekken[selected]?.n ?? null} better={new Map()} tiles={tiles} href={(n) => href({ plek: n })} />
          <p className="text-xs text-[var(--text-muted)]">
            Zijn score van vandaag, met daaronder conditie en wedstrijdritme. <span style={{ color: tone(0) }}>Groen</span> speelt op zijn niveau, <span style={{ color: tone(0.3) }}>geel</span> levert in, <span style={{ color: tone(0.8) }}>rood</span> levert veel in of kan niet spelen.
            {days != null && days > 1 && ` De conditie is die van ${shortDate(today)}; tot de wedstrijd herstellen spelers nog. Sla je save op de wedstrijddag op voor het beste advies.`}
            {!a.isActiveTactic && a.lineupTactic && <> <strong className="text-[var(--critical)]">Je opstelling in de save past bij {a.lineupTactic}.</strong> Daarom vergelijk ik met je beste elf.</>}
          </p>
        </section>
        <div className="flex flex-col gap-3 lg:col-span-2">
          {selected >= 0 && <SpotToday a={a} index={selected} xi={xi} gone={gone} rest={rest} toggle={toggle} close={href({ plek: null })} />}
          <Changes a={a} swaps={swaps} base={base} best={best} gone={absent} rest={rest} toggle={toggle} />
          {selected < 0 && <Bench a={a} players={available} best={best} />}
        </div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-3">
        <Card title="Niet beschikbaar">
          {!a.matchday && <p className="text-sm text-[var(--text-secondary)]">Klik op Sync om blessures en schorsingen te lezen.</p>}
          {a.matchday && (a.matchday.injuries == null || a.matchday.bans == null) && <p className="text-sm text-[var(--critical)]">{a.matchday.injuries == null ? "Blessures" : "Schorsingen"} kon ik niet uit je save lezen. Controleer ze in FM.</p>}
          {a.matchday && !absent.length && a.matchday.injuries && a.matchday.bans && <p className="text-sm text-[var(--text-secondary)]">Iedereen kan spelen.</p>}
          <ul className="flex flex-col gap-1.5">
            {absent.map((x) => <li key={x.uid} className="text-sm"><span className="font-medium">{nameOf(a, x.uid)}</span> <span className="text-xs text-[var(--text-secondary)]">{x.reason}</span></li>)}
          </ul>
        </Card>
        <Card title="Hierna">
          {later.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Nog geen wedstrijden bekend.</p>}
          <ul className="flex flex-col gap-1.5">
            {later.slice(0, 4).map((f) => (
              <li key={f.date + f.opponent} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{f.opponent} <span className="text-xs font-normal text-[var(--text-muted)]">{where(f)}</span></span>
                <span className="tabular shrink-0 text-xs text-[var(--text-secondary)]">{when(daysBetween(today, f.date))}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Controleer in FM">
          <p className="text-sm">
            {wrong.length > 0
              ? <strong className="text-[var(--critical)]">In je save staat {wrong.map((p) => p.label).join(", ")} zonder bal niet op de plek die je zou verwachten.</strong>
              : `In je save staan de plekken zonder bal goed: ${a.plekken.some((p) => p.slot === "DMCB") ? "je DM zakt in het midden en " : ""}niemand steekt over.`}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Gebruik je Quick Pick, kijk dan daarna bij <em>Both</em>. Quick Pick kan spelers zonder bal ongemerkt een andere plek geven (<a className="underline" href="https://fm-arena.com/threads/watch-out-for-a-nasty-quirk-when-you-use-quick-pick.448/" target="_blank" rel="noreferrer">FM-Arena</a>).</p>
        </Card>
      </div>
    </div>
  );
}

const when = (days: number) => (days === 0 ? "vandaag" : days === 1 ? "morgen" : `over ${days} dagen`);
const where = (f: Fixture) => {
  const name = f.competition_id == null ? "" : competitionName(f.competition_id);
  return `${f.home ? "thuis" : "uit"}${name && !name.startsWith("Competitie ") ? `, ${name}` : ""}`;
};
const nameOf = (a: Analysis, uid: number) => a.squad.find((p) => p.uid === uid)?.name ?? `Speler ${uid}`;
const fitness = (p: Player) => `conditie ${pct10k(p.condition)}, ritme ${pct10k(p.sharpness)}`;

function RestLink({ p, rest, toggle }: { p: Player; rest: Set<number>; toggle: (uid: number) => string }) {
  return <Link scroll={false} href={toggle(p.uid)} className="shrink-0 text-xs text-[var(--accent)] hover:underline">{rest.has(p.uid) ? "Toch opstellen" : "Rust geven"}</Link>;
}

/** Wat je in FM moet aanpassen om van je opstelling naar de beste elf van vandaag te gaan. */
function Changes({ a, swaps, base, best, gone, rest, toggle }: {
  a: Analysis; swaps: ReturnType<typeof changes<Player>>; base: XiSlot<Player>[]; best: XiSlot<Player>[]; gone: Absent[]; rest: Set<number>; toggle: (uid: number) => string;
}) {
  const label = (i: number) => a.plekken[i].label;
  const why = (p: Player) => gone.find((x) => x.uid === p.uid && x.certain)?.reason ?? (rest.has(p.uid) ? "rust" : fitness(p));
  const same = !swaps.ins.length && !swaps.outs.length && !swaps.moves.length;
  const gain = best.reduce((s, x, i) => s + goalsOn(a.plekken[i], x.score ?? 0), 0)
    - base.reduce((s, x, i) => s + (x.player && !gone.some((g) => g.certain && g.uid === x.player!.uid) ? goalsOn(a.plekken[i], todayScore(x.player, a.plekken[i]) ?? 0) : 0), 0);
  const holes = base.some((x) => !x.player || gone.some((g) => g.certain && g.uid === x.player!.uid));
  const resting = [...rest].flatMap((uid) => a.squad.filter((p) => p.uid === uid && !base.some((x) => x.player?.uid === uid)));
  return (
    <Card title="Dit pas je aan" sub={same ? undefined : `Tegenover ${a.lineup ? "je opstelling in de save" : "je beste elf"}.${!holes && rest.size === 0 ? ` Levert ongeveer ${nl(Math.max(0, gain) / MATCHES, 2)} goals op in deze wedstrijd.` : ""}`}>
      {same && <p className="text-sm text-[var(--text-secondary)]">Niets. Wie er staat is ook vandaag je sterkste elf.</p>}
      <ul className="flex flex-col gap-1.5">
        {swaps.ins.map(({ player, index }) => <Row key={player.uid} tag="erin" color="var(--good)" p={player} text={`${label(index)}, ${fitness(player)}`} />)}
        {swaps.outs.map(({ player, index }) => <Row key={player.uid} tag="eruit" color="var(--critical)" p={player} text={`${label(index)}, ${why(player)}`} right={rest.has(player.uid) ? <RestLink p={player} rest={rest} toggle={toggle} /> : undefined} />)}
        {swaps.moves.map(({ player, from, to }) => <Row key={player.uid} tag="schuift" color="var(--text-secondary)" p={player} text={`${label(from)} → ${label(to)}`} />)}
        {resting.map((p) => <Row key={p.uid} tag="rust" color="var(--text-secondary)" p={p} text={fitness(p)} right={<RestLink p={p} rest={rest} toggle={toggle} />} />)}
      </ul>
    </Card>
  );
}

function Row({ tag, color, p, text, right }: { tag: string; color: string; p: Player; text: string; right?: React.ReactNode }) {
  return (
    <li className="tile flex items-center gap-3 px-3 py-1.5">
      <span className="w-14 shrink-0 rounded-full py-0.5 text-center text-[11px] font-semibold" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}>{tag}</span>
      <span className="min-w-0 flex-1">
        <Link href={`/speler/${p.uid}`} className="block truncate text-sm font-medium hover:underline">{p.name}</Link>
        <span className="block truncate text-xs text-[var(--text-secondary)]">{text}</span>
      </span>
      {right}
    </li>
  );
}

/** Per basisspeler wie hem tijdens de wedstrijd het best vervangt. */
function Bench({ a, players, best }: { a: Analysis; players: Player[]; best: XiSlot<Player>[] }) {
  // De keeper wissel je niet om vermoeidheid. Minste conditie bovenaan.
  const rows = injuryTest(players, a.plekken, todayScore, best)
    .filter((c) => c.starter && c.incoming && a.plekken[c.index].group !== "GK")
    .sort((x, y) => (x.starter!.condition ?? 10000) - (y.starter!.condition ?? 10000)).slice(0, 5);
  return (
    <Card title="Eerste wissels" sub="Je minst fitte basisspelers en wie er dan in komt.">
      <ul className="flex flex-col gap-1">
        {rows.map((c) => (
          <li key={c.index} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-3 text-sm">
            <span className="truncate text-xs text-[var(--text-secondary)]">{a.plekken[c.index].label}</span>
            <span className="truncate">
              {lastName(c.starter!.name)} <span className="tabular text-xs text-[var(--text-muted)]">{pct10k(c.starter!.condition)}</span> → <strong className="font-semibold">{lastName(c.incoming!.player.name)}</strong> <span className="tabular text-xs text-[var(--text-muted)]">{pct10k(c.incoming!.player.condition)}{c.moves.length ? ", met schuiven" : ""}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Iedereen die deze plek kan spelen, met zijn score fit en vandaag. */
function SpotToday({ a, index, xi, gone, rest, toggle, close }: {
  a: Analysis; index: number; xi: XiSlot<Player>[]; gone: Set<number>; rest: Set<number>; toggle: (uid: number) => string; close: string;
}) {
  const plek = a.plekken[index];
  const at = new Map(xi.flatMap((x, i) => (x.player ? [[x.player.uid, i] as const] : [])));
  const list = a.squad
    .filter((p) => eligibleFamiliarity(p.positions, plek.slot) >= MIN_FAMILIARITY)
    .flatMap((p) => { const now = todayScore(p, plek), fit = ownScore(p, plek); return now == null || fit == null ? [] : [{ p, now, fit }]; })
    .sort((x, y) => y.now - x.now).slice(0, 6);
  return (
    <Card title={plek.label} right={<Link href={close} scroll={false} className="text-xs text-[var(--accent)] hover:underline">Sluiten</Link>}>
      <table className="dt">
        <thead><tr><th>Speler</th><th className="num">Fit</th><th className="num">Vandaag</th><th /></tr></thead>
        <tbody>
          {list.map(({ p, now, fit }) => {
            const i = at.get(p.uid);
            return (
              <tr key={p.uid} className={i === index ? "font-semibold" : ""}>
                <td className="max-w-40">
                  <span className="block truncate">{p.name}</span>
                  <span className="block truncate text-xs font-normal text-[var(--text-muted)]" title={`Mist nu ${nl(speedLost(p), 1)} punt Pace en Acceleration`}>
                    {gone.has(p.uid) ? "kan niet spelen" : `${pct10k(p.condition)} · ritme ${pct10k(p.sharpness)}`}{i != null && i !== index ? ` · speelt ${a.plekken[i].label}` : ""}
                  </span>
                </td>
                <td className="num">{nl(fit, 1)}</td>
                <td className="num" style={{ color: tone(fit - now) }}>{nl(now, 1)}</td>
                <td className="num">{!gone.has(p.uid) && <RestLink p={p} rest={rest} toggle={toggle} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
