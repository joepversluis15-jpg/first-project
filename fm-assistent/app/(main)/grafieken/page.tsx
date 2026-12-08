import Link from "next/link";
import { activeSave, analyze, competitionName, scoutedWithInfo } from "@/lib/fm";
import { GROUPS, GROUP_LABEL, type Group } from "@/lib/scoring";
import { median, stripPoints, wagePoints, wageTrend } from "@/lib/charts";
import { money, nl } from "@/lib/format";
import { Card, Table, td, th } from "../ui";
import { Legend, StripChart, WageChart } from "./charts";

const chip = (on: boolean) =>
  `rounded-md px-2 py-1 text-xs ${on ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;

export default async function GrafiekenPage({ searchParams }: PageProps<"/grafieken">) {
  const save = (await activeSave())!;
  const sp = await searchParams;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden in deze save.</Card>;
  const comp = competitionName(a.competition.competition_id);
  const all = sp.alle === "1";

  const scoutedAll = await scoutedWithInfo(save, a.competition);
  const scouted = scoutedAll.filter((s) => all || s.inCompetition);
  const own = a.squad.map((p) => ({ uid: p.uid, name: p.name, club_name: p.club_name, natural_positions: p.natural_positions, attributes: p.attributes }));
  const scoutIn = scouted.map((s) => ({ uid: s.player_uid, name: s.name, club: s.club, codes: s.codes, attributes: s.attributes }));

  const scores = stripPoints(own, scoutIn, "score");
  const speeds = stripPoints(own, scoutIn, "snelheid");
  const medians = Object.fromEntries(GROUPS.map((g) => [g, median(a.groupScores[g] ?? [])])) as Record<Group, number | null>;

  const wages = new Map<number, number | null>([
    ...a.squad.map((p) => [p.uid, p.wage] as const),
    ...scouted.map((s) => [s.player_uid, s.info?.wage ?? null] as const),
  ]);
  // Standaard de positie met de meeste punten in de salarisgrafiek.
  const counts = GROUPS.map((g) => [g, wagePoints(scores, wages, g).length] as const);
  const group: Group = GROUPS.includes(sp.groep as Group) ? (sp.groep as Group) : [...counts].sort((x, y) => y[1] - x[1])[0][0];
  const wpts = wagePoints(scores, wages, group);
  const trend = wageTrend(wpts);
  const nScouted = new Set(scores.filter((p) => !p.own).map((p) => p.uid)).size;

  const href = (q: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const merged = { groep: sp.groep as string | undefined, alle: all ? "1" : undefined, ...q };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/grafieken?${s}` : "/grafieken";
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
        Gescoute spelers:
        <Link href={href({ alle: null })} className={chip(!all)}>Alleen {comp}</Link>
        <Link href={href({ alle: "1" })} className={chip(all)}>Alle gescouten</Link>
        <span className="text-[var(--text-muted)]">
          {nScouted} gescout met genoeg bekende attributen · {a.squad.length} eigen spelers
        </span>
      </div>

      <Card
        title="Positiescore per positie"
        sub={`Elke speler staat bij elke positie die hij van nature speelt. De stippellijn is de mediaan van de basisspelers in de ${comp}.`}
      >
        <Legend medianLabel={`Mediaan basisspelers ${comp}`} />
        <StripChart points={scores} groups={GROUPS} groupLabel={GROUP_LABEL} medians={medians} xLabel="positiescore" />
      </Card>

      <Card title="Snelheid per positie" sub="Pace + Acceleration (2–40). De twee attributen die in de community-tests het meeste wedstrijden winnen.">
        <Legend />
        <StripChart points={speeds} groups={GROUPS.filter((g) => g !== "GK")} groupLabel={GROUP_LABEL} unit="" xLabel="Pace + Acceleration" />
      </Card>

      <Card
        title={`Positiescore tegenover salaris: ${GROUP_LABEL[group]}`}
        sub={trend
          ? `Stippellijn: trend over ${trend.n} spelers (r = ${nl(trend.r, 2)}). Boven de lijn = veel kwaliteit voor het salaris.`
          : `Nog geen trendlijn: daarvoor zijn minstens 5 spelers met een bekend salaris nodig (nu ${wpts.length}).`}
      >
        <div className="mb-3 flex flex-wrap gap-1">
          {counts.map(([g, n]) => (
            <Link key={g} href={href({ groep: g })} className={chip(g === group)} title={GROUP_LABEL[g]}>{g} <span className="opacity-70">{n}</span></Link>
          ))}
        </div>
        {wpts.length ? (
          <>
            <Legend />
            <WageChart points={wpts} trend={trend} groupLabel={GROUP_LABEL} />
          </>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">Geen spelers met een bekend salaris op deze positie.</p>
        )}
      </Card>

      <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
        <summary className="cursor-pointer text-sm font-medium">Tabel met alle punten ({scores.length})</summary>
        <div className="mt-3">
          <Table>
            <thead>
              <tr><th className={th}>Speler</th><th className={th}>Club</th><th className={th}>Positie</th><th className={th}>Score</th><th className={th}>Pace + Acc</th><th className={th}>Salaris p/w</th></tr>
            </thead>
            <tbody>
              {[...scores].sort((x, y) => GROUPS.indexOf(x.group) - GROUPS.indexOf(y.group) || y.x - x.x).map((p) => {
                const s = speeds.find((q) => q.uid === p.uid && q.group === p.group);
                return (
                  <tr key={`${p.uid}-${p.group}`}>
                    <td className={td}>
                      <Link href={`/speler/${p.uid}`} className="hover:text-[var(--accent)] hover:underline">{p.name}</Link>
                      <span className="ml-1 text-[10px] text-[var(--text-muted)]">{p.own ? "eigen" : "gescout"}</span>
                    </td>
                    <td className={`${td} text-xs text-[var(--text-secondary)]`}>{p.club ?? "–"}</td>
                    <td className={`${td} text-xs`}>{GROUP_LABEL[p.group]}</td>
                    <td className={`${td} tabular`}>{nl(p.x, 1)}{p.lo !== p.hi && <span className="ml-1 text-xs text-[var(--text-muted)]">({nl(p.lo, 1)}–{nl(p.hi, 1)})</span>}</td>
                    <td className={`${td} tabular`}>{s ? (s.lo === s.hi ? s.lo : `${s.lo}–${s.hi}`) : "–"}</td>
                    <td className={`${td} tabular`}>{money(wages.get(p.uid))}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      </details>
    </div>
  );
}
