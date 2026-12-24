import Link from "next/link";
import { activeSave, analyze, competitionName, loadClubState, loadMatches, type Analysis } from "@/lib/fm";
import { BENCH, benchSummary, lines, shapeOf, shapeOfMatch, summarize, type Bench, type LineResult, type Match, type Summary, type Verdict } from "@/lib/tactic-check";
import { nl, shortDate, signed } from "@/lib/format";
import { Card, Stats, chip } from "../../ui";
import { TeamTabs } from "../tabs";

const LINE_NAME: Record<string, string> = { GK: "Keeper", DC: "Centrale verdedigers", DM: "DM", MR: "Rechterflank", ML: "Linkerflank", MC: "Middenvelders", ST: "Spitsen" };
const VERDICT: Record<Verdict, { text: string; color: string }> = {
  boven: { text: "beter", color: "var(--good)" }, volgens: { text: "op niveau", color: "var(--text-secondary)" },
  onder: { text: "blijft achter", color: "var(--critical)" }, weinig: { text: "te vroeg", color: "var(--text-muted)" },
};
/** Vanaf dit verschil in xG per wedstrijd noem ik het anders; bij tien wedstrijden is minder toeval. */
const XG_GAP = 0.4;

export default async function TactiekPage({ searchParams }: PageProps<"/team/tactiek">) {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const [everything, state, sp] = await Promise.all([loadMatches(save), loadClubState(save), searchParams]);
  if (!everything.length || !a.tactic) {
    return <div className="flex flex-col gap-2"><TeamTabs on="tactiek" /><Card title="Tactiekcheck">{a.tactic ? "Nog geen officiële wedstrijden van dit seizoen bekend. Klik op Sync om ze uit je save te lezen." : "Er staat geen tactiek in je save."}</Card></div>;
  }

  const league = sp.welke === "competitie";
  const all = league ? everything.filter((m) => m.competition_id != null && a.competitions.some((c) => c.competition_id === m.competition_id && c.standings.some((r) => r.club_uid === save.managed_club_uid))) : everything;
  const shapes = state.tactics.map(shapeOf);
  const shape = shapeOf(a.tactic);
  const played = new Map(all.map((m) => [m, shapeOfMatch(m, shapes)]));
  const mine = all.filter((m) => played.get(m) === shape);
  const bench = BENCH[a.tactic.name] ?? null;
  const me = summarize(mine), test = bench && benchSummary(bench);
  const result = bench ? lines(mine, bench) : [];
  const versions = state.tactics.filter((t) => shapeOf(t) === shape).length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TeamTabs on="tactiek" />
        <span className="seg">
          <Link scroll={false} href="/team/tactiek" className={chip(!league)}>Alle officiële wedstrijden</Link>
          <Link scroll={false} href="/team/tactiek?welke=competitie" className={chip(league)}>Alleen competitie</Link>
        </span>
      </div>
      <Stats
        items={[
          { icon: "team", label: "Gespeeld met deze tactiek", value: mine.length, note: `van ${all.length} wedstrijden dit seizoen` },
          { icon: "groei", label: "xG-verschil per wedstrijd", value: me ? signed(me.xgf - me.xga, 2) : "–", note: test ? `test op FM-Arena ${signed(test.xgf - test.xga, 2)}` : "geen test bekend" },
          { icon: "beker", label: "Punten per wedstrijd", value: me ? nl(me.points, 2) : "–", note: test ? `test op FM-Arena ${nl(test.points, 2)}` : "geen test bekend" },
        ]}
      />
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <div className="flex flex-col gap-3 lg:col-span-3">
          <Card title="Conclusie">
            {conclusion(a, me, test, result).map((t, i) => <p key={i} className={i ? "mt-1.5 text-sm" : "text-sm font-medium"}>{t}</p>)}
          </Card>
          <Card title="xG-verschil per wedstrijd" sub={<><Key color="var(--accent-fill)" /> {a.tactic.name} <Key color="var(--track-line)" /> andere tactiek of onbekend{test && <> <span aria-hidden="true" className="mx-1 inline-block w-4 border-t-2 border-dashed border-[var(--text-secondary)] align-middle" /> test op FM-Arena</>}</>}>
            <Chart matches={all} mine={new Set(mine)} line={test ? test.xgf - test.xga : null} />
          </Card>
        </div>
        <div className="flex flex-col gap-3 lg:col-span-2">
          {bench ? <Lines result={result} n={mine.length} bench={bench} /> : (
            <Card title="Per positie">
              <p className="text-sm text-[var(--text-secondary)]">Van {a.tactic.name} heb ik geen FM-Arena-test. Kies links bij Tactiek een andere, of geef me de link naar de test.</p>
            </Card>
          )}
        </div>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <Compare className="lg:col-span-3" all={all} played={played} tactics={state.tactics} current={shape} test={test} name={a.tactic.name} />
        <Card className="lg:col-span-2" title="Zo lees je dit">
          <p className="text-xs text-[var(--text-secondary)]">
            FM-Arena test met andere spelers en tegenstanders dan jij. Kijk dus vooral welke linie afwijkt van de rest, minder naar de hoogte zelf.
            Met welke tactiek je speelde, lees ik af aan de posities van je basisspelers.{versions > 1 && ` Je hebt ${versions} versies met dezelfde posities; die kan ik niet uit elkaar houden.`}
            {" "}Oefenduels tellen niet mee.
          </p>
        </Card>
      </div>
      <details className="card px-4 py-2.5">
        <summary className="cursor-pointer text-sm font-medium">Alle {all.length} wedstrijden</summary>
        <table className="dt mt-2">
          <thead><tr><th>Datum</th><th>Tegenstander</th><th>Tactiek</th><th className="num">Uitslag, jij eerst</th><th className="num">xG</th><th className="num">Schoten</th><th className="num">Balbezit</th></tr></thead>
          <tbody>
            {[...all].reverse().map((m) => (
              <tr key={m.date + m.opponent}>
                <td className="whitespace-nowrap">{shortDate(m.date)}</td>
                <td>{m.opponent} <span className="text-xs text-[var(--text-muted)]">{m.home ? "thuis" : "uit"}{league ? "" : place(m)}</span></td>
                <td className="text-xs text-[var(--text-secondary)]">{state.tactics.find((t) => shapeOf(t) === played.get(m)) ? family(state.tactics, played.get(m)!) : "onbekend"}</td>
                <td className="num">{m.goals_for ?? "–"}–{m.goals_against ?? "–"}</td>
                <td className="num">{m.xg_for == null ? "–" : `${nl(m.xg_for, 1)}–${nl(m.xg_against ?? 0, 1)}`}</td>
                <td className="num">{m.shots_for == null ? "–" : `${m.shots_for}–${m.shots_against}`}</td>
                <td className="num">{m.possession == null ? "–" : `${m.possession}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

const place = (m: Match) => { const n = m.competition_id == null ? "" : competitionName(m.competition_id); return n && !n.startsWith("Competitie ") ? `, ${n}` : ", beker of Europa"; };
/** Versies met dezelfde posities delen een naam: "LXS 2143". */
function family(tactics: NonNullable<Analysis["tactic"]>[], shape: string): string {
  const names = tactics.filter((t) => shapeOf(t) === shape).map((t) => t.name);
  if (names.length < 2) return names[0] ?? "onbekend";
  const words = names.map((n) => n.split(" "));
  const same: string[] = [];
  for (let i = 0; words.every((w) => w[i] != null && w[i] === words[0][i]); i++) same.push(words[0][i]);
  return same.join(" ") || names[0];
}

function conclusion(a: Analysis, me: Summary | null, test: Summary | null, result: LineResult[]): React.ReactNode[] {
  if (!me) return [`Ik vond geen wedstrijden waarin je zeker met ${a.tactic!.name} speelde.`, "De save bewaart per speler ongeveer de laatste twintig wedstrijden. Speel er een paar en klik op Sync."];
  if (!test) return [`Je haalt ${nl(me.points, 2)} punten en ${signed(me.xgf - me.xga, 2)} xG per wedstrijd met deze tactiek.`];
  const out: React.ReactNode[] = [];
  const attack = me.xgf - test.xgf, defence = test.xga - me.xga;
  const total = attack + defence;
  const small = me.n < 10;
  out.push(total >= XG_GAP ? "Je haalt meer uit de tactiek dan de test." : total <= -XG_GAP ? "Je haalt minder uit de tactiek dan de test." : "Je speelt ongeveer zoals de test voorspelt.");
  out.push(<>Aanvallend maak je <strong>{nl(me.xgf, 2)}</strong> xG per wedstrijd (test {nl(test.xgf, 2)}), verdedigend geef je <strong>{nl(me.xga, 2)}</strong> weg (test {nl(test.xga, 2)}).{Math.min(attack, defence) <= -XG_GAP / 2 ? ` Je ${attack > defence ? "verdediging" : "aanval"} blijft dus achter bij de test.` : ""}</>);
  const luck = me.gf - me.xgf - (test.gf - test.xgf), save = me.xga - me.ga - (test.xga - test.ga);
  if (Math.abs(luck) >= 0.5) out.push(luck > 0 ? `Je scoort ${nl(luck, 1)} goal per wedstrijd meer dan je kansen waard zijn. Reken er niet op dat dit zo blijft.` : `Je scoort ${nl(-luck, 1)} goal per wedstrijd minder dan je kansen waard zijn. Dat trekt meestal bij.`);
  if (Math.abs(save) >= 0.5) out.push(save > 0 ? "Je krijgt minder tegen dan je kansen weggeeft. Dat is deels geluk of een sterke keeper." : "Je krijgt meer tegen dan je kansen weggeeft. Dat is deels pech, of je keeper is te zwak.");
  const behind = result.filter((r) => r.verdict === "onder");
  if (behind.length) out.push(<>Kijk eerst naar: <strong>{behind.map((r) => (LINE_NAME[r.code] ?? r.code).toLowerCase()).join(", ")}</strong>.</>);
  else if (result.some((r) => r.verdict !== "weinig")) out.push("Geen linie blijft duidelijk achter.");
  if (small) out.push(<span className="text-[var(--text-muted)]">Dit zijn pas {me.n} wedstrijden. Een paar zwakke tegenstanders tellen dan zwaar mee, dus zie het als een eerste indruk.</span>);
  return out;
}

const Key = ({ color }: { color: string }) => <span aria-hidden="true" className="ml-1 mr-0.5 inline-block size-2.5 rounded-[3px] align-baseline" style={{ background: color }} />;

/** Eén staaf per wedstrijd: omhoog is meer xG dan de tegenstander. */
function Chart({ matches, mine, line }: { matches: Match[]; mine: Set<Match>; line: number | null }) {
  const W = 700, H = 190, L = 30, B = 18;
  const val = (m: Match) => (m.xg_for == null || m.xg_against == null ? null : m.xg_for - m.xg_against);
  const vals = matches.flatMap((m) => val(m) ?? []);
  const top = Math.ceil(Math.max(1, line ?? 0, ...vals)), low = Math.floor(Math.min(0, ...vals));
  const y = (v: number) => 6 + ((top - v) / (top - low)) * (H - B - 6);
  const step = (W - L) / matches.length, w = Math.min(18, step - 2);
  const ticks = Array.from({ length: top - low + 1 }, (_, i) => low + i).filter((t) => t % (top - low > 5 ? 2 : 1) === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="xG-verschil per wedstrijd, de cijfers staan onderaan bij alle wedstrijden">
      {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={t === 0 ? 1.5 : 1} /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">{t > 0 ? `+${t}` : t < 0 ? `−${-t}` : 0}</text></g>)}
      {matches.map((m, i) => {
        const v = val(m);
        if (v == null) return null;
        const x = L + i * step + (step - w) / 2, h = Math.max(1.5, Math.abs(y(v) - y(0)));
        return (
          <g key={m.date + m.opponent}>
            <rect x={x} y={v >= 0 ? y(0) - h : y(0)} width={w} height={h} rx="2.5" fill={mine.has(m) ? "var(--accent-fill)" : "var(--track-line)"} />
            <rect x={L + i * step} y={0} width={step} height={H - B} fill="transparent"><title>{`${shortDate(m.date)}, ${m.opponent} ${m.home ? "thuis" : "uit"}: ${m.goals_for ?? "?"}–${m.goals_against ?? "?"}, xG ${nl(m.xg_for!, 2)}–${nl(m.xg_against!, 2)}`}</title></rect>
          </g>
        );
      })}
      {line != null && <line x1={L} x2={W} y1={y(line)} y2={y(line)} stroke="var(--text-secondary)" strokeWidth="1.5" strokeDasharray="5 4" pointerEvents="none" />}
      <text x={L} y={H - 3} fontSize="11" fill="var(--text-muted)">{shortDate(matches[0].date)}</text>
      <text x={W} y={H - 3} textAnchor="end" fontSize="11" fill="var(--text-muted)">{shortDate(matches.at(-1)!.date)}</text>
    </svg>
  );
}

function Lines({ result, n, bench }: { result: LineResult[]; n: number; bench: Bench }) {
  return (
    <Card title="Per positie" right={<a href={bench.url} target="_blank" rel="noreferrer" className="text-xs text-[var(--accent)] hover:underline">Test op FM-Arena</a>}
      sub={`Goals en assists in ${n} ${n === 1 ? "wedstrijd" : "wedstrijden"} tegenover wat de test verwacht. Klik voor je spelers.`}>
      <ul className="flex flex-col gap-1.5">
        {result.map((r) => {
          const v = VERDICT[r.verdict];
          return (
            <li key={r.code}>
              <details className="tile px-3 py-1.5">
                <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto_5.5rem] items-center gap-3">
                  <span className="truncate text-sm font-medium">{LINE_NAME[r.code] ?? r.code}</span>
                  <span className="tabular text-right text-sm">
                    {r.attack
                      ? <><strong>{r.goals + r.assists}</strong> <span className="text-xs text-[var(--text-muted)]">verwacht {nl(r.expected, 0)}</span></>
                      : <><strong>{r.rating == null ? "–" : nl(r.rating, 2)}</strong> <span className="text-xs text-[var(--text-muted)]">cijfer, test {nl(r.bench.rating, 2)}</span></>}
                  </span>
                  <span className="rounded-full py-0.5 text-center text-[11px] font-semibold" style={{ color: v.color, background: `color-mix(in srgb, ${v.color} 14%, transparent)` }}>{v.text}</span>
                </summary>
                <table className="dt mt-1.5">
                  <thead><tr><th>Speler</th><th className="num">Min</th><th className="num">G</th><th className="num">A</th><th className="num">Cijfer</th></tr></thead>
                  <tbody>
                    {r.players.map((p) => <tr key={p.uid}><td className="max-w-36 truncate">{p.name}</td><td className="num">{p.min}</td><td className="num">{p.g}</td><td className="num">{p.a}</td><td className="num">{p.r == null ? "–" : nl(p.r, 2)}</td></tr>)}
                  </tbody>
                </table>
              </details>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Jouw tactieken onder elkaar, per wedstrijd gemiddeld. */
function Compare({ all, played, tactics, current, test, name, className }: {
  all: Match[]; played: Map<Match, string | null>; tactics: NonNullable<Analysis["tactic"]>[]; current: string; test: Summary | null; name: string; className: string;
}) {
  const rows = [...new Set(tactics.map(shapeOf))].flatMap((s) => {
    const sum = summarize(all.filter((m) => played.get(m) === s));
    return sum ? [{ key: s, label: family(tactics, s), sum, on: s === current }] : [];
  }).sort((x, y) => y.sum.n - x.sum.n);
  const rest = summarize(all.filter((m) => played.get(m) == null));
  const row = (key: string, label: React.ReactNode, s: Summary, cls = "", n: React.ReactNode = s.n) => (
    <tr key={key} className={cls}>
      <td>{label}</td><td className="num">{n}</td><td className="num">{nl(s.points, 2)}</td><td className="num">{nl(s.xgf, 2)}</td><td className="num">{nl(s.xga, 2)}</td><td className="num">{signed(s.xgf - s.xga, 2)}</td><td className="num">{nl(s.gf, 1)}–{nl(s.ga, 1)}</td>
    </tr>
  );
  return (
    <Card className={className} title="Je tactieken naast elkaar" sub="Gemiddeld per wedstrijd. De tegenstanders verschilden, dus kleine verschillen zeggen weinig.">
      <table className="dt">
        <thead><tr><th>Tactiek</th><th className="num">Gespeeld</th><th className="num">Punten</th><th className="num">xG voor</th><th className="num">xG tegen</th><th className="num">Verschil</th><th className="num">Goals</th></tr></thead>
        <tbody>
          {rows.map((r) => row(r.key, r.label, r.sum, r.on ? "font-semibold" : ""))}
          {rest && row("rest", "Opstelling onbekend of andere", rest, "text-[var(--text-muted)]")}
          {test && row("test", <>FM-Arena: {name}</>, test, "text-[var(--text-secondary)]", nl(test.n))}
        </tbody>
      </table>
    </Card>
  );
}
