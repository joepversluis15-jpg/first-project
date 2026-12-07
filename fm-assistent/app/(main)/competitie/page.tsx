import { activeSave, analyze, competitionName } from "@/lib/fm";
import { GROUP_LABEL, impactWeight, type Group } from "@/lib/scoring";
import { nl, signed } from "@/lib/format";
import { Card, Score, Stat, Table, td, th } from "../ui";

export default async function CompetitiePage() {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden in deze save.</Card>;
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

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={`Plek op selectiesterkte`} value={`${a.ownRank}e`} note={`van ${a.clubs.length} in de ${compName} (${a.competitionReason})`} />
        <Stat label="Verschil met de middenmoot" value={signed(own.strength - median.strength)} note={`doelsaldo/seizoen t.o.v. ${median.name}`} />
        <Stat label="Verschil met nummer 7" value={seventh ? signed(own.strength - seventh.strength) : "–"} note={seventh ? `doelsaldo/seizoen t.o.v. ${seventh.name}` : ""} />
        <Stat label="Gemiddelde positiescore" value={nl(own.avgScore, 1)} note={`beste club: ${nl(a.clubs[0].avgScore, 1)}`} />
      </div>

      <Card
        title={`Ranglijst op beste elf (${a.formation})`}
        sub={`Per club de beste elf op testattributen (positiekennis 15+). Verschil = verwacht doelsaldo per seizoen tegenover jouw elf: een grove schatting, alleen bruikbaar voor de rangorde. Verschillen onder ~4 zijn ruis.`}
      >
        <Table>
          <thead>
            <tr>
              <th className={th}>#</th><th className={th}>Club</th><th className={th}>Gem. score</th><th className={th}>Verschil met jou</th>
              {groups.map((g) => <th key={g} className={th}>{g}</th>)}
              <th className={th}>Stand nu</th>
            </tr>
          </thead>
          <tbody>
            {a.clubs.map((c, i) => (
              <tr key={c.club_uid} className={c.isOwn ? "bg-[var(--surface-2)] font-medium" : ""}>
                <td className={`${td} tabular text-[var(--text-muted)]`}>{i + 1}</td>
                <td className={td}>{c.name}</td>
                <td className={td}><Score value={c.avgScore} /></td>
                <td className={`${td} tabular`}>{c.isOwn ? "–" : signed(c.strength - own.strength)}</td>
                {groups.map((g) => <td key={g} className={`${td} text-[var(--text-secondary)]`}><Score value={groupAvg(c, g)} /></td>)}
                <td className={`${td} tabular text-[var(--text-muted)]`}>{c.standing ? `${c.standing.position}e · ${c.standing.points} pt` : "nieuw"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card title="Per linie" sub="Gemiddelde positiescore van je starters tegenover de competitie en de top 7. Doelsaldo = hoeveel je per seizoen achterloopt (−) of voorloopt (+) op de top 7 in die linie.">
        <Table>
          <thead>
            <tr><th className={th}>Linie</th><th className={th}>Plekken</th><th className={th}>Jij</th><th className={th}>Competitie</th><th className={th}>Top 7</th><th className={th}>Doelsaldo t.o.v. top 7</th></tr>
          </thead>
          <tbody>
            {groupRows.map((r) => (
              <tr key={r.g}>
                <td className={td}>{GROUP_LABEL[r.g]}</td>
                <td className={`${td} tabular`}>{r.count}</td>
                <td className={td}><Score value={r.mine} /></td>
                <td className={`${td} text-[var(--text-secondary)]`}><Score value={r.league} /></td>
                <td className={`${td} text-[var(--text-secondary)]`}><Score value={r.topAvg} /></td>
                <td className={`${td} tabular`} style={{ color: r.gdVsTop == null ? undefined : r.gdVsTop >= 0 ? "var(--good)" : "var(--critical)" }}>
                  {r.gdVsTop == null ? "–" : signed(r.gdVsTop)}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card title="Hoe dit werkt">
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-secondary)]">
          <li>Positiescore = gewogen gemiddelde van de attributen die in community-tests wedstrijden winnen (FM-Arena, patch 27.1.0). Vooral Pace, Acceleration, Stamina, en voor spitsen en centrale verdedigers Jumping Reach. CA telt niet mee.</li>
          <li>De vergelijking gebruikt de echte attributen uit de save, maar alleen als clubtotaal. Losse spelers van andere clubs zie je alleen via Scouting.</li>
          <li>Na een afgerond seizoen vergelijkt de site automatisch met de competitie waar je naartoe gaat. Je kunt dat op de Selectie-pagina aanpassen.</li>
        </ul>
      </Card>
    </div>
  );
}
