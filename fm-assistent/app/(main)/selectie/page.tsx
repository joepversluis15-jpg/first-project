import Link from "next/link";
import { activeSave, analyze, bestGroup, competitionName, type Player } from "@/lib/fm";
import { FORMATIONS, GROUP_LABEL, SLOT_LABEL, impactWeight, percentile, eligibleFamiliarity, wingWarning, MIN_FAMILIARITY, groupScore, type Slot } from "@/lib/scoring";
import { money, nl, pct10k, shortDate, signed, squadStatus } from "@/lib/format";
import { Attr, Card, Pct, Score, Stat, Table, td, th } from "../ui";
import { SettingSelect } from "../controls";

export default async function SelectiePage() {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden in deze save.</Card>;

  const xiUids = new Set(a.own.xi.map((x) => x.player?.uid));
  const priorities = [...a.slotComparisons].filter((s) => s.gainToP75 > 0.05).sort((x, y) => y.gainToP75 - x.gainToP75);
  const compName = competitionName(a.competition.competition_id);

  // Hele selectie: beste positie, score en percentiel tegenover de basisspelers in de competitie.
  const rows = a.squad
    .map((p) => {
      const best = bestGroup(p);
      return { p, best, pct: best ? percentile(best.score, a.groupScores[best.group] ?? []) : null };
    })
    .sort((x, y) => (y.best?.score ?? 0) - (x.best?.score ?? 0));

  // Diepte per plek: de beste drie kandidaten met 15+ positiekennis.
  const depth = (slot: Slot) =>
    a.squad
      .filter((p) => eligibleFamiliarity(p.positions, slot) >= MIN_FAMILIARITY)
      .map((p) => ({ p, s: groupScore(p.attributes, a.own.xi.find((x) => x.slot === slot)!.group) }))
      .filter((x) => x.s != null)
      .sort((x, y) => y.s! - x.s!)
      .slice(0, 3);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SettingSelect label="Formatie" setting="formation" value={a.formation} options={Object.keys(FORMATIONS).map((f) => ({ value: f, label: f }))} />
        <SettingSelect
          label="Vergelijk met"
          setting="competition_id"
          value={save.settings.competition_id ? String(save.settings.competition_id) : ""}
          options={[
            { value: "", label: `Automatisch (${compName})` },
            ...a.competitions.filter((c) => c.standings.length >= 20).map((c) => ({ value: String(c.competition_id), label: competitionName(c.competition_id) })),
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={`Sterkte beste elf in ${compName}`} value={`${a.ownRank}e`} note={`van ${a.clubs.length} · ${a.competitionReason}`} />
        <Stat label="Gemiddelde positiescore" value={nl(a.own.avgScore, 1)} note={`competitie: ${nl(a.clubs.reduce((s, c) => s + c.avgScore, 0) / a.clubs.length, 1)}`} />
        <Stat label="Eerste elftal" value={a.squad.filter((p) => p.team_slot === 0).length} note={`${a.squad.filter((p) => p.on_loan).length} gehuurd · ${a.loanedOut.length} verhuurd · ${a.squad.filter((p) => p.team_slot !== 0).length} jeugd/reserves`} />
        <Stat label="Grootste gat" value={priorities[0] ? SLOT_LABEL[priorities[0].slot] : "–"} note={priorities[0] ? `${signed(priorities[0].gainToP75)} doelsaldo bij een top-25%-speler` : "geen duidelijke zwakke plek"} />
      </div>

      <Card
        title={`Beste elf (${a.formation})`}
        sub={`Gekozen op testattributen per positie, alleen spelers met positiekennis ${MIN_FAMILIARITY}+. Percentiel = tegenover de basisspelers op die positie in de ${compName}.`}
      >
        <Table>
          <thead>
            <tr>
              <th className={th}>Plek</th><th className={th}>Speler</th><th className={th}>Score</th><th className={th}>Percentiel</th>
              <th className={th}>Mediaan comp.</th><th className={th}>Top 25%</th><th className={th}>Alternatieven</th>
            </tr>
          </thead>
          <tbody>
            {a.slotComparisons.map((s) => (
              <tr key={s.index}>
                <td className={`${td} font-medium`}>{SLOT_LABEL[s.slot]}</td>
                <td className={td}>
                  {s.mine.player ? <PlayerName p={s.mine.player} /> : <span className="text-[var(--critical)]">niemand met 15+ positiekennis</span>}
                  {s.mine.player && wingWarning(s.mine.player.positions, s.slot) && (
                    <span className="ml-1 text-[10px] text-[var(--critical)]" title="Met bal speelt dit slot op het middenveld: daar mist hij positiekennis">{wingWarning(s.mine.player.positions, s.slot)}</span>
                  )}
                </td>
                <td className={td}><Score value={s.mine.score} /></td>
                <td className={td}><Pct value={s.pct} /></td>
                <td className={`${td} text-[var(--text-secondary)]`}><Score value={s.median} /></td>
                <td className={`${td} text-[var(--text-secondary)]`}><Score value={s.p75} /></td>
                <td className={`${td} text-xs text-[var(--text-secondary)]`}>
                  {depth(s.slot).filter((d) => d.p.uid !== s.mine.player?.uid).slice(0, 2).map((d) => `${d.p.name} (${nl(d.s!, 1)})`).join(", ") || "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {priorities.length > 0 && (
        <Card title="Waar de meeste winst zit" sub="Doelsaldo per seizoen als je de basisspeler vervangt door iemand op het niveau van de beste 25% in de competitie. Grove schatting op basis van community-tests.">
          <ol className="flex flex-col gap-2 text-sm">
            {priorities.slice(0, 5).map((s, i) => (
              <li key={s.index} className="flex flex-wrap items-baseline gap-x-2">
                <span className="tabular w-5 text-[var(--text-muted)]">{i + 1}.</span>
                <span className="font-medium">{SLOT_LABEL[s.slot]} · {GROUP_LABEL[s.group]}</span>
                <span className="tabular text-[var(--good)]">{signed(s.gainToP75)} doelsaldo</span>
                <span className="text-[var(--text-secondary)]">
                  nu {s.mine.player?.name ?? "niemand"} ({s.mine.score != null ? nl(s.mine.score, 1) : "–"}), doel ≥ {nl(s.p75, 1)}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Elk punt positiescore op {SLOT_LABEL[priorities[0].slot]} is ongeveer {nl(impactWeight(priorities[0].group), 1)} doelsaldo per seizoen waard. Zoek op Pace en Acceleration{priorities[0].group === "ST" || priorities[0].group === "CB" ? ", en Jumping Reach" : ""}.
          </p>
        </Card>
      )}

      <SquadTable title={`Eerste elftal (${rows.filter((r) => r.p.team_slot === 0).length})`} rows={rows.filter((r) => r.p.team_slot === 0)} xiUids={xiUids} />
      <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
        <summary className="cursor-pointer text-sm font-medium">Jeugd en reserves ({rows.filter((r) => r.p.team_slot !== 0).length})</summary>
        <div className="mt-3">
          <SquadTable rows={rows.filter((r) => r.p.team_slot !== 0)} xiUids={xiUids} bare />
        </div>
      </details>

      {a.loanedOut.length > 0 && (
        <Card title="Verhuurd" sub="Spelen elders en tellen niet mee in de beste elf.">
          <Table>
            <thead>
              <tr><th className={th}>Speler</th><th className={th}>Leeftijd</th><th className={th}>Bij</th><th className={th}>Beste positie</th><th className={th}>Score</th><th className={th}>Terug</th><th className={th}>Waarde</th></tr>
            </thead>
            <tbody>
              {a.loanedOut.map((p) => {
                const best = bestGroup(p);
                return (
                  <tr key={p.uid}>
                    <td className={td}>{p.name}</td>
                    <td className={`${td} tabular`}>{p.age ?? "–"}</td>
                    <td className={`${td} text-[var(--text-secondary)]`}>{p.club_name}</td>
                    <td className={`${td} text-xs`}>{best ? GROUP_LABEL[best.group] : "–"}</td>
                    <td className={td}><Score value={best?.score} /></td>
                    <td className={`${td} text-xs`}>{shortDate(p.loan_end)}</td>
                    <td className={`${td} text-xs`}>{money(p.transfer_value)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}

function PlayerName({ p }: { p: Player }) {
  return (
    <span>
      <Link href={`/speler/${p.uid}`} className="hover:text-[var(--accent)] hover:underline">{p.name}</Link>
      {p.on_loan && <span className="ml-1 rounded bg-[var(--surface-2)] px-1 text-[10px] text-[var(--text-secondary)]">huur {p.loan_parent_club_name}</span>}
      {p.personality && p.personality.pressure <= 5 && <span className="ml-1 text-[10px] text-[var(--critical)]" title="Lage Pressure kost ~0,15 xPts per wedstrijd">pressure {p.personality.pressure}</span>}
    </span>
  );
}

type SquadRow = { p: Player; best: ReturnType<typeof bestGroup>; pct: number | null };

function SquadTable({ title, rows, xiUids, bare = false }: { title?: string; rows: SquadRow[]; xiUids: Set<number | undefined>; bare?: boolean }) {
  const table = (
    <Table>
      <thead>
        <tr>
          <th className={th}>Speler</th><th className={th}>Leeftijd</th><th className={th}>Posities</th><th className={th}>Beste positie</th>
          <th className={th}>Score</th><th className={th}>Perc.</th><th className={th}>Pac</th><th className={th}>Acc</th><th className={th}>Sta</th>
          <th className={th}>Str</th><th className={th}>Ant</th><th className={th}>JR</th><th className={th}>CA</th><th className={th}>Sharp</th>
          <th className={th}>Status</th><th className={th}>Contract</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ p, best, pct }) => (
          <tr key={p.uid}>
            <td className={td}><PlayerName p={p} />{xiUids.has(p.uid) && <span className="ml-1 text-xs text-[var(--accent)]">XI</span>}</td>
            <td className={`${td} tabular`}>{p.age ?? "–"}</td>
            <td className={`${td} text-xs text-[var(--text-secondary)]`}>{(p.natural_positions ?? []).join(", ")}</td>
            <td className={`${td} text-xs`}>{best ? GROUP_LABEL[best.group] : "–"}</td>
            <td className={td}><Score value={best?.score} /></td>
            <td className={td}><Pct value={pct} /></td>
            {(["pace", "acceleration", "stamina", "strength", "anticipation", "jumping_reach"] as const).map((k) => (
              <td key={k} className={td}><Attr v={p.attributes?.[k]} /></td>
            ))}
            <td className={`${td} tabular text-[var(--text-muted)]`}>{p.ca ?? "–"}</td>
            <td className={`${td} tabular`}>{pct10k(p.sharpness)}</td>
            <td className={`${td} text-xs text-[var(--text-secondary)]`}>{squadStatus(p.squad_status)}</td>
            <td className={`${td} text-xs text-[var(--text-secondary)]`}>{p.on_loan ? `huur t/m ${shortDate(p.loan_end)}` : shortDate(p.contract_end)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
  if (bare) return table;
  return <Card title={title} sub="Gesorteerd op positiescore op de beste positie. CA staat er ter info bij maar telt niet mee.">{table}</Card>;
}
