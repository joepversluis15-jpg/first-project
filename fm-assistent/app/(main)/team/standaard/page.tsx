import Link from "next/link";
import { activeSave, analyze, type Player } from "@/lib/fm";
import { FILES, JOBS, LISTS, SITUATIONS, SOURCE, STEPS, TAKERS, ZAZ_DEFEND, cornerPlan, defendPlan, foot, present, rank, type Job } from "@/lib/set-pieces";
import { setPieceFiles } from "@/lib/sync-status";
import { attrLabel } from "@/lib/attributes";
import { nl, signed } from "@/lib/format";
import { Card } from "../../ui";
import { lastName } from "../pitch";
import { TeamTabs } from "../tabs";
import { Steps, type StepItem } from "./steps";

const a = "text-[var(--accent)] hover:underline";

export default async function StandaardPage() {
  const save = (await activeSave())!;
  const [an, files] = await Promise.all([analyze(save), setPieceFiles()]);
  if (!an) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const xi = (an.lineup ?? an.own.xi).flatMap((x) => (x.player ? [x.player] : []));
  const starters = new Set(xi.map((p) => p.uid));
  const squad = an.squad.filter((p) => p.team_slot === 0 || starters.has(p.uid));
  const has = present(files ?? []);
  const loose = FILES.filter((f) => f.id !== "best");
  const corner = cornerPlan(xi), defend = defendPlan(xi);
  const done = (save.settings.setPieces ?? []).filter((x) => (STEPS as readonly string[]).includes(x));

  const steps: StepItem[] = [
    {
      id: "bestand", title: "Zet de set in je map",
      body: has.has("best") ? <>Best_of_Set_Pieces staat klaar.</> : (
        <>
          Eén bestand met de beste set per situatie: <strong>Best_of_Set_Pieces</strong>, in het <a className={a} href={SOURCE} target="_blank" rel="noreferrer">bericht van Purity van 5 december</a>. Zet het in <em>Documents\Sports Interactive\Football Manager 27\set pieces</em>.
          {files && loose.some((f) => has.has(f.id)) && <> Je hebt al {loose.filter((f) => has.has(f.id)).map((f) => f.name).join(" en ")}. Met A15 alleen heb je de corner al, en die levert het meest op.</>}
        </>
      ),
    },
    { id: "laden", title: "Laad hem in FM", body: <>Tactics → Set Pieces → pijltje naast de naam van de routine → <em>Load All Routines</em>. Dit vervangt wat er staat; bewaar je eigen routines eerst via hetzelfde menu. Doe het voor een wedstrijd, niet tijdens.</> },
    { id: "nemers", title: "Kies de nemers", body: <>Neem de namen onder <em>Nemers</em> over. Penalty&apos;s hebben een eigen tabblad naast Set Pieces.</> },
    { id: "lijsten", title: "Zet de lijsten op volgorde", body: <>Klik bij een routine op <em>Aerial Threats</em>, <em>Creators</em> enzovoort en neem de volgorde onderaan over. Doet je set piece coach dit? Zet het op jezelf bij Club → Responsibilities → Set Pieces.</> },
    { id: "keeper", title: "Laat je keeper achterin", body: <>Zet <em>Goalkeeper Up for Attacking Set Pieces</em> uit. Stond dit de hele wedstrijd aan, dan kostte het in drie tests 0,2 tot 0,3 tegengoals per wedstrijd.</> },
  ];

  return (
    <div className="flex flex-col gap-2">
      <TeamTabs on="standaard" />
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Zo stel je het in" right={<span className="tabular text-xs text-[var(--text-secondary)]">{done.length} van {steps.length} gedaan</span>}>
          <Steps items={steps} done={done} />
        </Card>
        <Card className="lg:col-span-2" title="Nemers" sub="De beste drie van je selectie. Vet staat in je opstelling.">
          <div className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2">
            {TAKERS.map((job) => <Ranked key={job} job={job} players={squad} starters={starters} n={3} feet={job !== "penalty" && job !== "ingooi"} />)}
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Bij een corner van links draait een rechtsvoetige bal naar het doel toe (<em>Inswinger</em>), van rechts een linksvoetige. Voor de ingooi van A15 heb je geen verre ingooier nodig.</p>
        </Card>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card title="Jouw elf bij een eigen corner" sub={`Uit ${an.lineup ? "je opstelling in de save" : "je beste elf"}. Zo raak je geen kopper kwijt aan een andere taak.`}>
          {corner ? (
            <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              <Spot k="Nemer" v={[corner.taker]} />
              <Spot k="In de zestien" v={corner.box} />
              <Spot k="Rand van de zestien" v={corner.edge} />
              <Spot k="Blijft achter" v={corner.back} />
            </dl>
          ) : <Incomplete />}
          <p className="mt-2 text-xs text-[var(--text-muted)]">Gebaseerd op één nemer, twee op de rand en twee achterin. Vraagt de routine andere aantallen, houd dan de volgorde aan.</p>
        </Card>
        <Card title="Jouw elf bij een corner tegen" sub="Plekken zoals in de set van ZaZ, de beste kopper op de eerste plek.">
          {defend ? (
            <ol className="grid gap-x-5 gap-y-1 text-sm sm:grid-cols-2">
              {defend.box.map((p, i) => <li key={p.uid} className="flex items-baseline gap-2"><span className="tabular w-6 shrink-0 text-xs text-[var(--text-muted)]">A{i + 1}</span><span className="min-w-0 truncate"><Name p={p} /> <span className="text-xs text-[var(--text-secondary)]">{ZAZ_DEFEND[i]}</span></span></li>)}
              <li className="flex items-baseline gap-2"><span className="tabular w-6 shrink-0 text-xs text-[var(--text-muted)]">C1</span><span className="min-w-0 truncate"><Name p={defend.out} /> <span className="text-xs text-[var(--text-secondary)]">rand, voor de counter</span></span></li>
            </ol>
          ) : <Incomplete />}
        </Card>
      </div>

      <Card title="Volgorde per lijst in FM" sub="Reserves staan er ook in, voor als ze invallen. Vet staat in je opstelling. Zet FM een kopper achterin? Schuif hem dan omlaag bij Recovery Defenders.">
        <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          {LISTS.filter((j) => j !== "verdedigen").map((job) => <Ranked key={job} job={job} players={squad} starters={starters} n={8} />)}
          <div className="text-xs text-[var(--text-secondary)]"><h3 className="text-sm font-semibold text-[var(--text-primary)]">Aerial Defenders</h3>Zelfde volgorde als Aerial Threats.</div>
        </div>
      </Card>

      <div className="grid items-start gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Welke set per situatie" right={<a className={`text-xs ${a}`} href={SOURCE} target="_blank" rel="noreferrer">Test op FM-Arena</a>} sub="Doelsaldo per seizoen uit die situatie, met de beste van drie sets.">
          <table className="dt">
            <thead><tr><th>Situatie</th><th>In FM</th><th>Set</th><th className="num">Doelsaldo</th></tr></thead>
            <tbody>
              {SITUATIONS.map((s) => (
                <tr key={s.id}>
                  <td>{s.label} <span className="text-xs text-[var(--text-muted)]">{s.attack ? "voor" : "tegen"}</span></td>
                  <td className="text-xs text-[var(--text-secondary)]">{s.fm}</td>
                  <td>{s.pack}</td>
                  <td className="num" style={{ color: s.goals > 1 ? "var(--good)" : undefined }}>{signed(s.goals, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="lg:col-span-2" title="Hoe zeker is dit?">
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-xs text-[var(--text-secondary)]">
            <li>Het doelsaldo komt van één tester. Het is niet de winst tegenover je huidige instelling, want die is niet getest.</li>
            <li>De test is van voor versie 27.2.0. Sindsdien stellen tegenstanders hun standaardsituaties beter in, dus reken op minder.</li>
            <li>Eén gebruiker meldde dat een corner uit de set van Purity op het veld anders uitkomt dan op de afbeelding. Kijk dus een paar corners terug.</li>
            <li>Welke attributen tellen staat bij <a className={a} href="https://fmportugal.net/en/bolas-paradas-fm27/" target="_blank" rel="noreferrer">FMPortugal</a>. Hoe zwaar ze wegen is mijn schatting.</li>
            <li>Standaardsituaties trainen lijkt weinig te doen: een kleine test zag geen verschil.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

const Name = ({ p }: { p: Player }) => <Link href={`/speler/${p.uid}`} className="font-medium hover:underline">{lastName(p.name)}</Link>;
const Incomplete = () => <p className="text-sm text-[var(--text-secondary)]">Je opstelling is niet compleet: ik heb een keeper en tien veldspelers nodig.</p>;

function Spot({ k, v }: { k: string; v: Player[] }) {
  return <><dt className="text-xs leading-5 text-[var(--text-secondary)]">{k}</dt><dd>{v.map((p, i) => <span key={p.uid}>{i > 0 && ", "}<Name p={p} /></span>)}</dd></>;
}

function Ranked({ job, players, starters, n, feet }: { job: Job; players: Player[]; starters: Set<number>; n: number; feet?: boolean }) {
  const j = JOBS[job];
  const why = Object.keys(j.weights).map(attrLabel).join(", ");
  return (
    <section className="min-w-0">
      <h3 className="text-sm font-semibold">{j.fm ?? j.label}{j.fm && <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">{j.label.toLowerCase()}</span>}</h3>
      <p className="truncate text-[11px] text-[var(--text-muted)]" title={why}>{why}</p>
      <ol className="mt-1 flex flex-col gap-0.5">
        {rank(players, job).slice(0, n).map(({ p, s }, i) => (
          <li key={p.uid} className={`flex items-baseline gap-2 text-sm ${starters.has(p.uid) ? "font-semibold" : "text-[var(--text-secondary)]"}`}>
            <span className="tabular w-3 shrink-0 text-xs font-normal text-[var(--text-muted)]">{i + 1}</span>
            <Link href={`/speler/${p.uid}`} className="min-w-0 flex-1 truncate hover:underline">{lastName(p.name)}{feet && foot(p) && <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">{foot(p) === "beide" ? "beide voeten" : foot(p)}</span>}</Link>
            <span className="tabular shrink-0">{nl(s, 1)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
