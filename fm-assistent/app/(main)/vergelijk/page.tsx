import Link from "next/link";
import { activeSave, analyze, bestGroup, competitionName, scoutedWithInfo } from "@/lib/fm";
import { GROUPS, GROUP_LABEL, groupScore, rangeScore, type Group } from "@/lib/scoring";
import { alternatives, attrLines, gdDiff, verdict, type Verdict } from "@/lib/compare";
import { attrLabel } from "@/lib/attributes";
import { money, nl, shortDate, signed } from "@/lib/format";
import { Attr, Card, Table, td, th } from "../ui";

type Scouted = Awaited<ReturnType<typeof scoutedWithInfo>>[number];

const select = "rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1.5 text-sm text-[var(--text-primary)]";

export default async function VergelijkPage({ searchParams }: PageProps<"/vergelijk">) {
  const save = (await activeSave())!;
  const sp = await searchParams;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden in deze save.</Card>;

  // Gescoute spelers bij clubs in je vergelijkingscompetitie (behalve je eigen club).
  const scoutedAll = await scoutedWithInfo(save, a.competition);
  const info = new Map(scoutedAll.map((s) => [s.player_uid, s.info]));
  const codesOf = (s: Scouted) => s.codes;
  const clubOf = (s: Scouted) => s.club; // huidige club; het rapport kan van voor een transfer zijn
  const scouted = scoutedAll.filter((s) => s.inCompetition).sort((x, y) => x.name.localeCompare(y.name));
  const outside = scoutedAll.length - scouted.length;

  const squad = [...a.squad].sort((x, y) => x.name.localeCompare(y.name));
  const own = squad.find((p) => String(p.uid) === sp.a) ?? null;
  const other = scouted.find((s) => String(s.player_uid) === sp.b) ?? null;
  const ownBest = own ? bestGroup(own) : null;
  const group: Group = GROUPS.includes(sp.groep as Group) ? (sp.groep as Group) : ownBest?.group ?? "CB";
  const ownScore = own ? groupScore(own.attributes, group) : null;
  const otherScore = other ? rangeScore(other.attributes, group) : null;
  const comp = competitionName(a.competition.competition_id);

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Speler vergelijken"
        sub={`Jouw speler (exacte attributen uit de save) tegenover een gescoute speler van een club in de ${comp} (wat je scouts zien). ${scouted.length} gescoute spelers in de ${comp}${outside ? `, ${outside} elders (niet te kiezen)` : ""}.`}
      >
        <form className="flex flex-wrap items-end gap-3 text-sm" action="/vergelijk">
          <label className="flex flex-col gap-1 text-xs text-[var(--text-secondary)]">
            Jouw speler
            <select name="a" defaultValue={own ? String(own.uid) : ""} className={select}>
              <option value="">Kies…</option>
              {squad.map((p) => <option key={p.uid} value={p.uid}>{p.name}{p.team_slot !== 0 ? " (jeugd/res.)" : ""}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-[var(--text-secondary)]">
            Gescoute speler
            <select name="b" defaultValue={other ? String(other.player_uid) : ""} className={select}>
              <option value="">Kies… (of bekijk alternatieven)</option>
              {scouted.map((s) => <option key={s.player_uid} value={s.player_uid}>{s.name} · {clubOf(s) ?? "?"}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-[var(--text-secondary)]">
            Positie
            <select name="groep" defaultValue={group} className={select}>
              {GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
            </select>
          </label>
          <button className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white">Vergelijk</button>
        </form>
      </Card>

      {typeof sp.b === "string" && sp.b !== "" && !other && (
        <Card>
          {(() => {
            const s = scoutedAll.find((x) => String(x.player_uid) === sp.b);
            return s
              ? `${s.name} speelt niet bij een club in de ${comp}${clubOf(s) ? ` (nu: ${clubOf(s)})` : ""}. Vergelijken kan alleen met spelers uit je competitie.`
              : "Deze speler is niet gescout in deze save.";
          })()}
        </Card>
      )}

      {own && other && (
        <>
          <Card title={`${own.name} tegenover ${other.name}`} sub={`Als ${GROUP_LABEL[group]}. Groen = zeker beter; bij een bereik dat jouw waarde overlapt is het onzeker.`}>
            <Table>
              <thead>
                <tr><th className={th}></th><th className={th}>{own.name}</th><th className={th}>{other.name}</th><th className={th}>Beter</th></tr>
              </thead>
              <tbody>
                <Line label="Club" a={own.club_name ?? "–"} b={clubOf(other) ?? "–"} />
                <Line label="Leeftijd" a={own.age ?? "–"} b={other.age ?? info.get(other.player_uid)?.age ?? "–"} />
                <Line label="Posities" a={(own.natural_positions ?? []).join(", ") || "–"} b={codesOf(other).join(", ") || "–"} />
                <Line label="Salaris" a={own.wage != null ? `${money(own.wage)} p/w` : "–"} b={other.wage_text ?? (info.get(other.player_uid)?.wage != null ? `${money(info.get(other.player_uid)!.wage)} p/w` : "–")} />
                <Line label="Contract tot" a={shortDate(own.contract_end)} b={other.contract_text ?? shortDate(info.get(other.player_uid)?.contract_end)} />
                <Line label="Waarde" a={money(own.transfer_value)} b={other.value_text ?? money(info.get(other.player_uid)?.transfer_value)} />
                <Line label="Scoutkennis" a="–" b={other.knowledge != null ? `${other.knowledge}%${other.recommendation ? ` · ${other.recommendation}` : ""}` : "–"} />
                <tr>
                  <td className={`${td} font-medium`}>Score {group}</td>
                  <td className={`${td} tabular font-medium`}>{ownScore != null ? nl(ownScore, 1) : "–"}</td>
                  <td className={`${td} tabular font-medium`}>
                    {otherScore ? <>{nl(otherScore.mid, 1)}{otherScore.low !== otherScore.high && <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">({nl(otherScore.low, 1)}–{nl(otherScore.high, 1)})</span>}</> : "te weinig bekend"}
                  </td>
                  <td className={td}><VerdictTag v={ownScore != null && otherScore ? scoreVerdict(ownScore, otherScore) : "onbekend"} a={own.name} b={other.name} /></td>
                </tr>
                {ownScore != null && otherScore && (() => {
                  const gd = gdDiff(group, ownScore, otherScore);
                  return (
                    <tr>
                      <td className={`${td} font-medium`}>Doelsaldo/seizoen</td>
                      <td className={`${td} text-xs text-[var(--text-muted)]`} colSpan={2}>
                        als {other.name} {own.name} vervangt: <span className="tabular font-medium" style={{ color: gd.mid > 0 ? "var(--good)" : gd.mid < 0 ? "var(--critical)" : undefined }}>{signed(gd.mid)}</span>
                        {gd.low !== gd.high && <> (tussen {signed(gd.low)} en {signed(gd.high)})</>}
                      </td>
                      <td className={td}></td>
                    </tr>
                  );
                })()}
              </tbody>
            </Table>
          </Card>

          <Card title={`Attributen die tellen voor ${GROUP_LABEL[group]}`} sub="Gewicht = doelsaldo per seizoen per punt. Zwaarste eerst.">
            <Table>
              <thead>
                <tr><th className={th}>Attribuut</th><th className={th}>Gewicht</th><th className={th}>{own.name}</th><th className={th}>{other.name}</th><th className={th}>Beter</th></tr>
              </thead>
              <tbody>
                {attrLines(group, own.attributes, other.attributes).map((l) => (
                  <tr key={l.key}>
                    <td className={td}>{attrLabel(l.key)}</td>
                    <td className={`${td} tabular text-[var(--text-muted)]`}>{nl(l.weight, 2)}</td>
                    <td className={td}><Attr v={l.own} /></td>
                    <td className={`${td} tabular`}>{l.scout ? (l.scout.min === l.scout.max ? <Attr v={l.scout.min} /> : `${l.scout.min}–${l.scout.max}`) : <span className="text-[var(--text-muted)]">onbekend</span>}</td>
                    <td className={td}><VerdictTag v={l.verdict} a={own.name} b={other.name} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title="Alle posities" sub="Score per positiegroep. Handig als de gescoute speler op een andere plek beter past.">
            <Table>
              <thead>
                <tr><th className={th}>Positie</th><th className={th}>{own.name}</th><th className={th}>{other.name}</th><th className={th}>Beter</th></tr>
              </thead>
              <tbody>
                {GROUPS.map((g) => {
                  const o = groupScore(own.attributes, g);
                  const s = rangeScore(other.attributes, g);
                  return (
                    <tr key={g} className={g === group ? "bg-[var(--surface-2)]" : undefined}>
                      <td className={td}>{GROUP_LABEL[g]}</td>
                      <td className={`${td} tabular`}>{o != null ? nl(o, 1) : "–"}</td>
                      <td className={`${td} tabular`}>{s ? `${nl(s.mid, 1)}${s.low !== s.high ? ` (${nl(s.low, 1)}–${nl(s.high, 1)})` : ""}` : "te weinig bekend"}</td>
                      <td className={td}><VerdictTag v={o != null && s ? scoreVerdict(o, s) : "onbekend"} a={own.name} b={other.name} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card>
        </>
      )}

      {own && ownScore != null && (() => {
        const alts = alternatives(group, ownScore, scouted.map((s) => ({ ...s, uid: s.player_uid, codes: codesOf(s) })));
        return (
          <Card
            title={`Betere alternatieven voor ${own.name} als ${GROUP_LABEL[group]}`}
            sub={`Gescoute spelers in de ${comp} die deze positie van nature spelen en een hogere middenscore hebben dan ${nl(ownScore, 1)}.`}
          >
            {alts.length ? (
              <Table>
                <thead>
                  <tr><th className={th}>Speler</th><th className={th}>Club</th><th className={th}>Leeftijd</th><th className={th}>Score</th><th className={th}>Doelsaldo</th><th className={th}>Kennis</th><th className={th}></th></tr>
                </thead>
                <tbody>
                  {alts.map((x) => (
                    <tr key={x.uid}>
                      <td className={td}><Link href={`/speler/${x.uid}`} className="hover:text-[var(--accent)] hover:underline">{x.name}</Link></td>
                      <td className={`${td} text-xs text-[var(--text-secondary)]`}>{clubOf(x) ?? "–"}</td>
                      <td className={`${td} tabular`}>{x.age ?? "–"}</td>
                      <td className={`${td} tabular`}>{nl(x.score.mid, 1)}{x.score.low !== x.score.high && <span className="ml-1 text-xs text-[var(--text-muted)]">({nl(x.score.low, 1)}–{nl(x.score.high, 1)})</span>}</td>
                      <td className={`${td} tabular text-[var(--good)]`}>{signed(x.gd.mid)}</td>
                      <td className={`${td} tabular`}>{x.knowledge != null ? `${x.knowledge}%` : "–"}</td>
                      <td className={td}>
                        <Link href={`/vergelijk?a=${own.uid}&b=${x.uid}&groep=${group}`} className="text-xs text-[var(--accent)] hover:underline">vergelijk</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Geen gescoute speler in de {comp} die op deze positie beter is. Scout meer spelers op deze positie via de Scouting-pagina.</p>
            )}
          </Card>
        );
      })()}
    </div>
  );
}

/** Oordeel op de getoonde waarden (1 decimaal): 14,46 tegen 14,54 is "gelijk", niet "beter". */
const r1 = (x: number) => Math.round(x * 10) / 10;
const scoreVerdict = (own: number, s: { low: number; high: number }) => verdict(r1(own), { min: r1(s.low), max: r1(s.high) });

function Line({ label, a, b }: { label: string; a: React.ReactNode; b: React.ReactNode }) {
  return (
    <tr>
      <td className={`${td} text-[var(--text-secondary)]`}>{label}</td>
      <td className={`${td} text-xs`}>{a}</td>
      <td className={`${td} text-xs`}>{b}</td>
      <td className={td}></td>
    </tr>
  );
}

function VerdictTag({ v, a, b }: { v: Verdict; a: string; b: string }) {
  if (v === "eigen") return <span className="text-xs text-[var(--good)]">{a}</span>;
  if (v === "scout") return <span className="text-xs text-[var(--good)]">{b}</span>;
  if (v === "gelijk") return <span className="text-xs text-[var(--text-muted)]">gelijk</span>;
  if (v === "onzeker") return <span className="text-xs text-[var(--text-muted)]">onzeker</span>;
  return <span className="text-xs text-[var(--text-muted)]">–</span>;
}
