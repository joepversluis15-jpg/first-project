import Link from "next/link";
import { activeSave, analyze, bestGroup, competitionName, type Player } from "@/lib/fm";
import { GROUPS, GROUP_LABEL, SLOT_LABEL, impactWeight, percentile, eligibleFamiliarity, MIN_FAMILIARITY, groupScore, type Group } from "@/lib/scoring";
import { money, nl, pct10k, shortDate, signed, squadStatus } from "@/lib/format";
import { Attr, Card, Pct, Score, Stats, Table } from "../ui";
import { DataTable, type Column, type Row } from "../data-table";
import { Pitch } from "./pitch";

const ATTRS = [
  ["pace", "Pac", "Pace"], ["acceleration", "Acc", "Acceleration"], ["stamina", "Sta", "Stamina"],
  ["strength", "Str", "Strength"], ["anticipation", "Ant", "Anticipation"], ["jumping_reach", "JR", "Jumping Reach"],
] as const;

export default async function SelectiePage() {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden in deze save.</Card>;

  const xiUids = new Set(a.own.xi.map((x) => x.player?.uid));
  const priorities = [...a.slotComparisons].filter((s) => s.gainToP75 > 0.05).sort((x, y) => y.gainToP75 - x.gainToP75);
  const compName = competitionName(a.competition.competition_id);

  // Per plek de beste twee vervangers met 15+ positiekennis (niet de basisspeler zelf).
  const alternatives = new Map(a.slotComparisons.map((s) => [s.index, a.squad
    .filter((p) => p.uid !== s.mine.player?.uid && eligibleFamiliarity(p.positions, s.slot) >= MIN_FAMILIARITY)
    .map((p) => ({ name: p.name, score: groupScore(p.attributes, s.group) }))
    .filter((x): x is { name: string; score: number } => x.score != null)
    .sort((x, y) => y.score - x.score)
    .slice(0, 2)]));

  // Hele selectie plus verhuurde spelers in één tabel; de knoppen erboven filteren.
  const players: { p: Player; kind: "eerste" | "jeugd" | "verhuurd" }[] = [
    ...a.squad.map((p) => ({ p, kind: p.team_slot === 0 ? "eerste" as const : "jeugd" as const })),
    ...a.loanedOut.map((p) => ({ p, kind: "verhuurd" as const })),
  ];
  const counts = { eerste: 0, jeugd: 0, verhuurd: 0 };
  for (const x of players) counts[x.kind]++;

  const columns: Column[] = [
    { key: "name", label: "Speler" },
    { key: "age", label: "Lft", num: true, asc: true },
    { key: "pos", label: "Posities" },
    { key: "best", label: "Beste positie" },
    { key: "score", label: "Score", num: true, title: "Positiescore op zijn beste positie (1-20)" },
    { key: "pct", label: "Perc.", num: true, title: `Percentiel tegenover de basisspelers op die positie in de ${compName}` },
    ...ATTRS.map(([k, l, t]) => ({ key: k, label: l, title: t, num: true })),
    { key: "ca", label: "CA", num: true, title: "Ter info: telt niet mee in de score" },
    { key: "sharp", label: "Sharp", num: true },
    { key: "status", label: "Status" },
    { key: "contract", label: "Contract", asc: true },
    { key: "value", label: "Waarde", num: true },
  ];

  const rows: Row[] = players.map(({ p, kind }) => {
    const best = bestGroup(p);
    const pct = best && kind !== "verhuurd" ? percentile(best.score, a.groupScores[best.group] ?? []) : null;
    const end = kind === "verhuurd" || p.on_loan ? p.loan_end : p.contract_end;
    return {
      id: p.uid,
      tags: [kind, ...(best ? [best.group] : [])],
      search: `${p.name} ${(p.natural_positions ?? []).join(" ")}`,
      cells: {
        name: { v: p.name, n: <PlayerName p={p} xi={xiUids.has(p.uid)} /> },
        age: p.age,
        pos: { v: (p.natural_positions ?? []).join(", "), n: <span className="text-xs text-[var(--text-secondary)]">{(p.natural_positions ?? []).join(", ")}</span> },
        best: { v: best?.group ?? null, n: best ? <span className="text-xs">{GROUP_LABEL[best.group]}</span> : null },
        score: { v: best?.score ?? null, n: <Score value={best?.score} /> },
        pct: { v: pct, n: <Pct value={pct} /> },
        ...Object.fromEntries(ATTRS.map(([k]) => [k, { v: p.attributes?.[k] ?? null, n: <Attr v={p.attributes?.[k]} /> }])),
        ca: { v: p.ca, n: <span className="text-[var(--text-muted)]">{p.ca ?? "–"}</span> },
        sharp: { v: p.sharpness, n: pct10k(p.sharpness) },
        status: {
          v: kind === "verhuurd" ? "verhuurd" : squadStatus(p.squad_status),
          n: <span className="text-xs text-[var(--text-secondary)]">{kind === "verhuurd" ? `verhuurd aan ${p.club_name}` : squadStatus(p.squad_status)}</span>,
        },
        contract: {
          v: end ?? null,
          n: <span className="text-xs text-[var(--text-secondary)]">{kind === "verhuurd" ? `terug ${shortDate(end)}` : p.on_loan ? `huur t/m ${shortDate(end)}` : shortDate(end)}</span>,
        },
        value: { v: p.transfer_value, n: <span className="text-xs">{money(p.transfer_value)}</span> },
      },
    };
  });

  const groupOptions = GROUPS.filter((g) => rows.some((r) => r.tags!.includes(g)));

  return (
    <div className="flex flex-col gap-3">
      <Stats
        items={[
          { label: `Sterkte beste elf in ${compName}`, value: `${a.ownRank}e`, note: `van ${a.clubs.length} · ${a.competitionReason}` },
          { label: "Gem. positiescore beste elf", value: nl(a.own.avgScore, 1), note: `competitie: ${nl(a.clubs.reduce((s, c) => s + c.avgScore, 0) / a.clubs.length, 1)}` },
          { label: "Eerste elftal", value: counts.eerste, note: `${a.squad.filter((p) => p.on_loan).length} gehuurd · ${counts.verhuurd} verhuurd · ${counts.jeugd} jeugd/res.` },
          {
            label: "Grootste gat",
            value: priorities[0] ? SLOT_LABEL[priorities[0].slot] : "–",
            note: priorities[0] ? `${signed(priorities[0].gainToP75)} doelsaldo met een top-25%-speler` : "geen duidelijke zwakke plek",
          },
        ]}
      />

      <div className="grid gap-3 lg:grid-cols-5">
        <Card
          className="lg:col-span-3"
          title={`Beste elf (${a.formation})`}
          right={<Legend />}
          sub={`Positiekennis ${MIN_FAMILIARITY}+. Kleur en percentiel: tegenover de basisspelers op die positie in de ${compName}. Wijs een speler aan voor mediaan, top 25% en alternatieven.`}
        >
          <Pitch slots={a.slotComparisons} alternatives={alternatives} />
        </Card>

        <Card
          className="lg:col-span-2"
          title="Waar de meeste winst zit"
          sub="Doelsaldo per seizoen als de basisspeler vervangen wordt door iemand op het niveau van de beste 25% in de competitie."
        >
          {priorities.length ? (
            <ol className="flex flex-col divide-y divide-[var(--border)] text-sm">
              {priorities.slice(0, 6).map((s) => (
                <li key={s.index} className="flex items-baseline gap-2 py-1.5">
                  <span className="w-12 shrink-0 font-medium">{SLOT_LABEL[s.slot]}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">
                    {s.mine.player?.name ?? "niemand"} <span className="tabular">{s.mine.score != null ? nl(s.mine.score, 1) : "–"}</span>
                    {" → "}<span className="tabular">≥ {nl(s.p75, 1)}</span>
                  </span>
                  <span className="tabular shrink-0 font-semibold text-[var(--good)]">{signed(s.gainToP75)}</span>
                  <Link href={`/scouting?plek=${s.slot}`} className="shrink-0 text-xs text-[var(--accent)] hover:underline">scout</Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Geen plek waar een top-25%-speler duidelijk winst oplevert.</p>
          )}
          {priorities[0] && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Elk punt positiescore op {SLOT_LABEL[priorities[0].slot]} is ongeveer {nl(impactWeight(priorities[0].group), 1)} doelsaldo per seizoen.
              Zoek op Pace en Acceleration{priorities[0].group === "ST" || priorities[0].group === "CB" ? ", en Jumping Reach" : ""}.
            </p>
          )}
          <details className="mt-3 border-t border-[var(--border)] pt-2">
            <summary className="cursor-pointer text-xs font-medium text-[var(--text-secondary)]">Cijfers per plek</summary>
            <div className="mt-2">
              <Table>
                <thead>
                  <tr><th>Plek</th><th>Speler</th><th className="num">Score</th><th className="num">Perc.</th><th className="num">Mediaan</th><th className="num">Top 25%</th></tr>
                </thead>
                <tbody>
                  {a.slotComparisons.map((s) => (
                    <tr key={s.index}>
                      <td className="font-medium">{SLOT_LABEL[s.slot]}</td>
                      <td className="max-w-40 truncate">{s.mine.player?.name ?? <span className="text-[var(--critical)]">niemand</span>}</td>
                      <td className="num"><Score value={s.mine.score} /></td>
                      <td className="num"><Pct value={s.pct} /></td>
                      <td className="num text-[var(--text-secondary)]"><Score value={s.median} /></td>
                      <td className="num text-[var(--text-secondary)]"><Score value={s.p75} /></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </details>
        </Card>
      </div>

      <Card title="Selectie" sub="Klik op een kolomkop om te sorteren. CA staat er ter info bij maar telt niet mee.">
        <DataTable
          columns={columns}
          rows={rows}
          initialSort={{ key: "score", dir: -1 }}
          searchable
          maxHeight="calc(100vh - 110px)"
          filters={[
            {
              initial: "eerste",
              options: [
                { value: "eerste", label: `Eerste elftal ${counts.eerste}` },
                { value: "jeugd", label: `Jeugd/reserves ${counts.jeugd}` },
                ...(counts.verhuurd ? [{ value: "verhuurd", label: `Verhuurd ${counts.verhuurd}` }] : []),
                { value: "", label: "Alles" },
              ],
            },
            {
              label: "Beste positie",
              options: [{ value: "", label: "Alle" }, ...groupOptions.map((g: Group) => ({ value: g, label: g, title: GROUP_LABEL[g] }))],
            },
          ]}
        />
      </Card>
    </div>
  );
}

function Legend() {
  return (
    <span className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
      <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-[var(--good)]" />top 25%</span>
      <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-[var(--text-secondary)]" />midden</span>
      <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-[var(--critical)]" />onderste 25%</span>
    </span>
  );
}

function PlayerName({ p, xi }: { p: Player; xi: boolean }) {
  return (
    <span>
      <Link href={`/speler/${p.uid}`} className="hover:text-[var(--accent)] hover:underline">{p.name}</Link>
      {xi && <span className="ml-1 text-[10px] font-semibold text-[var(--accent)]">XI</span>}
      {p.on_loan && <span className="ml-1 rounded bg-[var(--surface-2)] px-1 text-[10px] text-[var(--text-secondary)]">huur</span>}
      {p.personality && p.personality.pressure <= 5 && <span className="ml-1 text-[10px] text-[var(--critical)]" title="Lage Pressure kost ~0,15 xPts per wedstrijd">pressure {p.personality.pressure}</span>}
    </span>
  );
}
