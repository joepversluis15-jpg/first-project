import Link from "next/link";
import { pctOn, type Analysis, type Player } from "@/lib/fm";
import { bestBench, playingTime, promisedTime, wants, type BenchPlace } from "@/lib/bench";
import type { XiSlot } from "@/lib/scoring";
import { nl, pct10k, shortDate, squadStatus } from "@/lib/format";
import type { Growth } from "@/lib/potential";
import { Card, GrowthBar, GrowthTag, Score } from "../ui";
import { lastName } from "./pitch";

const OR = new Intl.ListFormat("nl", { type: "disjunction" });
const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Pas vanaf hier noemen we het achterlopen: onze normen zijn schattingen. */
const LATE = 0.1;

/** De beste negen wissels bij dit elftal, wie voor wie erin gaat, en wie er minuten tekortkomt. */
export function BenchRow({ a, xi: eleven, players, growth: grow, today: real, compare }: {
  a: Analysis; xi: XiSlot<Player>[]; players: Player[]; /** toon hoe ver ze kunnen groeien */ growth?: Map<number, Growth>; /** reken met conditie en ritme van nu */ today?: boolean; /** vergelijk met de bank in je save */ compare?: boolean;
}) {
  const fit = (p: Player) => (real ? p : { ...p, condition: 10000, sharpness: 10000 });
  const xi = eleven.map((x) => ({ ...x, player: x.player && fit(x.player) }));
  const day = a.save.in_game_date ?? new Date().toISOString().slice(0, 10);
  const info = new Map(a.rated.map((r) => [r.p.uid, r]));
  const total = a.rated.reduce((s, r) => s + (r.stats?.minutes ?? 0), 0) / 11;
  const promised = promisedTime(a.matchday?.promises, day);
  const time = (p: Player) => playingTime(p, info.get(p.uid)?.stats?.minutes ?? 0, total, promised.has(p.uid));
  const growth = (p: Player) => { const best = info.get(p.uid)?.best; return best ? best.future - best.now : 0; };
  const { places, changes, open, also } = bestBench(xi, a.plekken, players.map(fit), (p) => wants(time(p), p, growth(p)));
  const label = (i: number) => a.plekken[i].label;
  /** "AM links" -> "AM"; bij de vleugels doet de kant ertoe. */
  const short = (i: number) => (label(i).startsWith("W ") ? label(i) : label(i).split(" ")[0]);
  const uids = new Set(places.map((b) => b.player.uid));
  const savedIn = compare && a.subs.length ? places.filter((b) => !a.subs.includes(b.player.uid)) : [];
  const savedOut = compare ? a.subs.filter((u) => !uids.has(u)).flatMap((u) => a.squad.filter((p) => p.uid === u)) : [];

  const role = (b: BenchPlace<Player>) => {
    const change = changes.find((c) => c.player.uid === b.player.uid);
    if (change) return `wissel voor ${lastName(xi[change.index].player!.name)}`;
    if (b.covers.length) return `vervangt ${[...new Set(b.covers.map(short))].join(", ")}`;
    const t = time(b.player);
    if (t.promised) return "speeltijd beloofd";
    if (t.behind >= LATE) return "heeft minuten nodig";
    return !b.player.on_loan && (b.player.age ?? 99) <= 21 && growth(b.player) >= 0.3 ? `talent, groeit naar ${nl(b.score + growth(b.player), 1)}` : "extra keuze";
  };
  const squad = a.rated.filter((r) => r.kind === "eerste").map((r) => ({ p: r.p, t: time(r.p) }));
  const late = squad.filter((x) => x.t.promised || x.t.behind >= LATE).sort((x, y) => Number(y.t.promised) - Number(x.t.promised) || y.t.behind - x.t.behind);
  const seat = (uid: number) => (xi.some((x) => x.player?.uid === uid) ? "basis" : uids.has(uid) ? "bank" : "tribune");

  return (
    <div className="grid items-start gap-3 lg:grid-cols-5">
      <Card className="lg:col-span-3" title="Beste bank" sub={real ? "Bij dit elftal, met de conditie en het ritme van nu." : "Bij dit elftal, met iedereen fit."}>
        <ul className="grid gap-1.5 sm:grid-cols-3">
          {places.map((b) => (
            <li key={b.player.uid}>
              <Link href={`/speler/${b.player.uid}`} className="tile tile-link block min-w-0 px-2.5 py-1.5">
                <span className="flex items-baseline gap-2 text-[13px]">
                  <span className="truncate font-semibold">{lastName(b.player.name)}</span>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">{b.player.age}{b.player.on_loan ? ", huur" : ""}</span>
                  <span className="ml-auto shrink-0"><Score value={b.score} pct={pctOn(a.comparisons[b.index], b.score)} /></span>
                </span>
                <span className="flex gap-2 text-xs text-[var(--text-secondary)]"><span className="shrink-0 font-medium">{short(b.index)}</span><span className="truncate">{role(b)}</span>{real && <span className="tabular ml-auto shrink-0 text-[var(--text-muted)]">{pct10k(b.player.condition)}</span>}</span>
                {grow?.has(b.player.uid) && <span className="mt-1 flex items-center gap-2 text-xs"><GrowthBar g={grow.get(b.player.uid)!} className="min-w-0 flex-1" /><span className="tabular shrink-0 text-[var(--text-secondary)]">max <strong className="font-semibold text-[var(--text-primary)]">{grow.get(b.player.uid)!.pa}</strong></span><span className="w-12 shrink-0 text-right"><GrowthTag g={grow.get(b.player.uid)!} /></span></span>}
              </Link>
            </li>
          ))}
        </ul>
        {places.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Niemand over voor de bank.</p>}
        {open.length > 0 && <p className="mt-2 text-xs text-[var(--critical)]">Niemand op de bank kan invallen op {open.map(label).join(", ")}.</p>}
        <dl className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
          {changes.length > 0 && <><dt className="text-[var(--text-muted)]" title="Als je basisspelers na ruim een uur 25 punten conditie kwijt zijn">Wissels na een uur</dt><dd>{changes.map((c, i) => <span key={c.player.uid}>{i > 0 && ", "}<strong className="font-semibold">{lastName(c.player.name)}</strong> voor {lastName(xi[c.index].player!.name)}</span>)}</dd></>}
          {also.length > 0 && <><dt className="text-[var(--text-muted)]">Net zo goed</dt><dd>{also.map((x, i) => <span key={x.player.uid}>{i > 0 && ", "}<strong className="font-semibold">{lastName(x.player.name)}</strong> in plaats van {OR.format(x.instead.map((p) => lastName(p.name)))}</span>)}</dd></>}
          {compare && a.subs.length > 0 && <><dt className="text-[var(--text-muted)]">In je save</dt><dd>{savedIn.length === 0 ? "zit deze bank al klaar" : <>erin: <strong className="font-semibold">{savedIn.map((b) => lastName(b.player.name)).join(", ")}</strong>{savedOut.length > 0 && <>, eruit: {savedOut.map((p) => lastName(p.name)).join(", ")}</>}</>}</dd></>}
        </dl>
      </Card>
      <Card className="lg:col-span-2" title="Speeltijd en afspraken" sub="Gespeelde minuten dit seizoen tegenover de status in zijn contract.">
        {late.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Iedereen speelt ongeveer wat je hebt afgesproken.</p>}
        <ul className="flex flex-col gap-1.5">
          {late.map(({ p, t }) => (
            <li key={p.uid} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_3.5rem] items-center gap-2 text-xs">
              <Link href={`/speler/${p.uid}`} className="truncate text-[13px] font-medium hover:underline">{lastName(p.name)}</Link>
              <span className="truncate text-[var(--text-secondary)]" title={t.promised ? `Belofte tot ${shortDate(promised.get(p.uid))}` : undefined}>{t.promised ? "beloofd" : squadStatus(p.squad_status)}</span>
              <span className="relative h-1.5 rounded-full bg-[var(--track)]" title={`${pct(t.share)} gespeeld${t.want != null ? `, richtlijn ${pct(t.want)}` : ""}`}>
                <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--series-4)]" style={{ width: pct(Math.min(1, t.share)) }} />
                {t.want != null && <span className="absolute -inset-y-1 w-0.5 bg-[var(--text-secondary)]" style={{ left: pct(t.want) }} />}
              </span>
              <span className="text-right text-[var(--text-secondary)]">{seat(p.uid)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Het streepje is mijn richtlijn per status, FM geeft daar geen getal voor. Kwam iemand pas later, dan lijkt hij te weinig te spelen.{" "}
          {a.matchday?.promises == null ? "Klik op Sync om ook je beloftes aan spelers te lezen." : promised.size === 0 ? "Je hebt geen lopende belofte over speeltijd." : ""}
        </p>
      </Card>
    </div>
  );
}
