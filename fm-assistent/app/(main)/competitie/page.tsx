import { activeSave, analyze, competitionName } from "@/lib/fm";
import { GROUP_LABEL, impactWeight, type Group } from "@/lib/scoring";
import { nl, signed } from "@/lib/format";
import { SettingSelect } from "../controls";
import { Card, Score, Stats, Table } from "../ui";
import { DataTable, type Column, type Row } from "../data-table";

export default async function CompetitiePage() {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const compName = competitionName(a.competition.competition_id);
  const own = a.own;

  // Per positiegroep: jouw gemiddelde starter tegenover de rest, omgerekend naar doelsaldo.
  const groups = [...new Set(own.xi.map((x) => x.group))];
  const top = a.clubs.filter((c) => !c.isOwn).slice(0, 7);
  const groupAvg = (club: (typeof a.clubs)[number], g: Group) => {
    const xs = club.xi.filter((x) => x.group === g && x.score != null).map((x) => x.score!);
    return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null;
  };
  const groupRows = groups.map((g) => {
    const count = own.xi.filter((x) => x.group === g).length;
    const mine = groupAvg(own, g);
    const others = a.clubs.filter((c) => !c.isOwn).map((c) => groupAvg(c, g)).filter((v): v is number => v != null);
    const league = others.reduce((s, v) => s + v, 0) / others.length;
    const topVals = top.map((c) => groupAvg(c, g)).filter((v): v is number => v != null);
    const topAvg = topVals.reduce((s, v) => s + v, 0) / topVals.length;
    return { g, count, mine, league, topAvg, gdVsTop: mine != null ? (mine - topAvg) * impactWeight(g) * count : null };
  });

  const median = a.clubs[Math.floor(a.clubs.length / 2)];
  const seventh = a.clubs.filter((c) => !c.isOwn)[6];

  // Per linie: beste club in de competitie, om je eigen waarde tegen af te zetten (kleur in de tabel).
  const bestPerGroup = Object.fromEntries(groups.map((g) => [g, Math.max(...a.clubs.map((c) => groupAvg(c, g) ?? 0))]));
  const groupCell = (v: number | null, g: Group) => {
    if (v == null) return { v: null, n: null };
    const ownV = groupAvg(own, g);
    const color = ownV == null ? undefined : v > ownV + 0.25 ? "var(--critical)" : v < ownV - 0.25 ? "var(--good)" : undefined;
    return { v, n: <span className="tabular" style={{ color, fontWeight: v === bestPerGroup[g] ? 600 : undefined }}>{nl(v, 1)}</span> };
  };

  const columns: Column[] = [
    { key: "rank", label: "#", num: true, asc: true },
    { key: "club", label: "Club" },
    { key: "avg", label: "Gem. score", num: true },
    { key: "diff", label: "Verschil met jou", num: true, title: "Verwacht doelsaldo per seizoen tegenover jouw elf" },
    ...groups.map((g) => ({ key: g, label: g, title: GROUP_LABEL[g], num: true })),
    { key: "stand", label: "Stand nu", num: true, asc: true },
    { key: "pts", label: "Punten", num: true },
  ];
  const rows: Row[] = a.clubs.map((c, i) => ({
    id: c.club_uid,
    highlight: c.isOwn,
    search: c.name,
    cells: {
      rank: i + 1,
      club: c.name,
      avg: { v: c.avgScore, n: <Score value={c.avgScore} /> },
      diff: { v: c.isOwn ? 0 : c.strength - own.strength, n: c.isOwn ? "–" : signed(c.strength - own.strength) },
      ...Object.fromEntries(groups.map((g) => [g, groupCell(groupAvg(c, g), g)])),
      stand: { v: c.standing?.position ?? null, n: c.standing ? `${c.standing.position}e` : <span className="text-[var(--text-muted)]">nieuw</span> },
      pts: c.standing?.points ?? null,
    },
  }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <SettingSelect
          label="Vergelijk met"
          setting="competition_id"
          value={save.settings.competition_id ? String(save.settings.competition_id) : ""}
          options={[
            { value: "", label: `Automatisch (${compName})` },
            ...a.competitions.filter((c) => c.standings.length >= 18).map((c) => ({ value: String(c.competition_id), label: competitionName(c.competition_id) })),
          ]}
        />
      </div>
      <Stats
        items={[
          { label: "Plek op selectiesterkte", value: `${a.ownRank}e`, note: `van ${a.clubs.length} in de ${compName} (${a.competitionReason})` },
          { label: "Verschil met de middenmoot", value: signed(own.strength - median.strength), note: `doelsaldo/seizoen t.o.v. ${median.name}` },
          { label: "Verschil met nummer 7", value: seventh ? signed(own.strength - seventh.strength) : "–", note: seventh ? `doelsaldo/seizoen t.o.v. ${seventh.name}` : "" },
          { label: "Gemiddelde positiescore", value: nl(own.avgScore, 1), note: `beste club: ${nl(a.clubs[0].avgScore, 1)}` },
        ]}
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={`Ranglijst op beste elf · ${compName}`}
          sub="Elke club in jouw tactiek, met jouw rollen (positiekennis 15+). Verschil = verwacht doelsaldo per seizoen tegenover jouw elf; verschillen onder ~4 zijn ruis. Per linie: rood = beter dan jij, groen = slechter, vet = de beste."
        >
          <DataTable columns={columns} rows={rows} initialSort={{ key: "rank", dir: 1 }} />
        </Card>

        <div className="flex flex-col gap-3">
          <Card title="Per linie" sub="Je starters tegenover de competitie en de top 7. Doelsaldo = hoeveel je per seizoen achterloopt (−) of voorloopt (+) op de top 7.">
            <Table>
              <thead>
                <tr><th>Linie</th><th className="num">Jij</th><th className="num">Comp.</th><th className="num">Top 7</th><th className="num">Doelsaldo</th></tr>
              </thead>
              <tbody>
                {groupRows.map((r) => (
                  <tr key={r.g}>
                    <td title={GROUP_LABEL[r.g]}><span className="font-medium">{r.g}</span> <span className="text-xs text-[var(--text-muted)]">×{r.count}</span></td>
                    <td className="num"><Score value={r.mine} /></td>
                    <td className="num text-[var(--text-secondary)]"><Score value={r.league} /></td>
                    <td className="num text-[var(--text-secondary)]"><Score value={r.topAvg} /></td>
                    <td className="num font-medium" style={{ color: r.gdVsTop == null ? undefined : r.gdVsTop >= 0 ? "var(--good)" : "var(--critical)" }}>
                      {r.gdVsTop == null ? "–" : signed(r.gdVsTop)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Hoe dit werkt">
            <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--text-secondary)]">
              <li>Positiescore = gewogen gemiddelde van de attributen die in community-tests wedstrijden winnen (FM-Arena, patch 27.1.0). Vooral Pace, Acceleration, Stamina, en voor spitsen en centrale verdedigers Jumping Reach. CA telt niet mee.</li>
              <li>De vergelijking gebruikt de echte attributen uit de save, maar alleen als clubtotaal. Losse spelers van andere clubs zie je alleen via Scouting.</li>
              <li>Na een afgerond seizoen vergelijkt de site automatisch met de competitie waar je naartoe gaat. Je kunt dat hierboven aanpassen.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
