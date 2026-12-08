import Link from "next/link";
import { notFound } from "next/navigation";
import { activeSave, playerHistory } from "@/lib/fm";
import { bestShownGroup, buildTimeline, shownAttributes, shownGroups, showValue, type GroupScore } from "@/lib/history";
import { attrLabel } from "@/lib/attributes";
import { GROUP_LABEL, WEIGHTS } from "@/lib/scoring";
import { nl, shortDate, signed } from "@/lib/format";
import { Attr, Card, Table, td, th } from "../../ui";

export default async function SpelerPage({ params }: PageProps<"/speler/[uid]">) {
  const uid = Number((await params).uid);
  if (!Number.isInteger(uid)) notFound();
  const save = (await activeSave())!;
  const { rows, current, own } = await playerHistory(save, uid);
  if (!rows.length && !current) notFound();

  const timeline = buildTimeline(rows);
  const latest = timeline.at(-1);
  const name = current?.name ?? latest!.name;
  const positions = current?.natural_positions ?? [];
  const groups = shownGroups(timeline, positions);
  const keeper = groups[0] === "GK";
  const best = bestShownGroup(timeline, groups, positions);
  const key = new Set(best ? Object.keys(WEIGHTS[best]) : []);
  const attrs = shownAttributes(timeline, keeper);
  const back = own ? "/selectie" : "/scouting";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={back} className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          ← {own ? "Selectie" : "Scouting"}
        </Link>
        <h2 className="mt-1 text-lg font-semibold">{name}</h2>
        <p className="text-xs text-[var(--text-muted)]">
          {[current?.club_name ?? latest?.club_name, current?.age != null ? `${current.age} jaar` : null, current?.natural_positions?.join(", ")]
            .filter(Boolean).join(" · ")}
          {" · "}{own ? "eigen speler: exacte attributen uit de save" : "gescout: attributen zoals je scouts ze zien"}
          {" · "}
          <Link href={own ? `/vergelijk?a=${uid}` : `/vergelijk?b=${uid}`} className="text-[var(--accent)] hover:underline">
            vergelijken
          </Link>
        </p>
      </div>

      {!timeline.length ? (
        <Card>
          Nog geen momentopnamen van deze speler.{" "}
          {own ? "Klik op Nu synchroniseren om de eerste vast te leggen." : "Die komt bij de volgende scan van een screenshot met deze speler."}
        </Card>
      ) : (
        <>
          <Card
            title="Positiescores door de tijd"
            sub={`Per momentopname. Tussen haakjes: het bereik bij een scoutingrapport. Groei wordt alleen getoond tussen exacte waarden.${timeline.length === 1 ? " Er is nog maar één momentopname; groei zie je na de volgende sync of scan." : ""}`}
          >
            <Table>
              <thead>
                <tr>
                  <th className={th}>In-game datum</th><th className={th}>Bron</th><th className={th}>Club</th><th className={th}>Leeftijd</th>
                  {groups.map((g) => <th key={g} className={th} title={GROUP_LABEL[g]}>{g}{g === best ? " ★" : ""}</th>)}
                  {own && <th className={th}>CA</th>}
                </tr>
              </thead>
              <tbody>
                {timeline.map((s) => (
                  <tr key={s.in_game_date + s.source}>
                    <td className={`${td} tabular`}>{shortDate(s.in_game_date)}</td>
                    <td className={`${td} text-xs text-[var(--text-secondary)]`}>{s.source === "save" ? "save" : "scout"}</td>
                    <td className={`${td} text-xs`}>{s.club_name ?? "–"}</td>
                    <td className={`${td} tabular`}>{s.age ?? "–"}</td>
                    {groups.map((g) => <td key={g} className={td}><ScoreCell v={s.scores[g]} d={s.scoreDeltas[g]} /></td>)}
                    {own && <td className={`${td} tabular text-[var(--text-muted)]`}>{s.ca ?? "–"}</td>}
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card
            title="Attributen"
            sub={best ? `Vetgedrukt: telt mee voor ${GROUP_LABEL[best]} (${best}), zijn beste positie nu.` : undefined}
          >
            <Table>
              <thead>
                <tr>
                  <th className={th}>Attribuut</th>
                  {timeline.map((s) => (
                    <th key={s.in_game_date + s.source} className={`${th} text-right`}>
                      {shortDate(s.in_game_date)}{s.source === "scout" && <span className="ml-1 font-normal">(scout)</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {attrs.map((k) => (
                  <tr key={k}>
                    <td className={`${td} ${key.has(k) ? "font-semibold" : "text-[var(--text-secondary)]"}`}>{attrLabel(k)}</td>
                    {timeline.map((s) => {
                      const v = s.attributes[k];
                      const d = s.deltas[k];
                      return (
                        <td key={s.in_game_date + s.source} className={`${td} text-right`}>
                          {typeof v === "number" ? <Attr v={v} /> : <span className="tabular">{showValue(v)}</span>}
                          {d != null && <Delta d={d} digits={0} />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}

function ScoreCell({ v, d }: { v: GroupScore | undefined; d: number | undefined }) {
  if (!v) return <span className="text-[var(--text-muted)]">–</span>;
  const range = v.low !== v.high;
  return (
    <span className="tabular">
      <span className="font-medium">{nl(v.mid, 1)}</span>
      {range && <span className="ml-1 text-xs text-[var(--text-muted)]">({nl(v.low, 1)}–{nl(v.high, 1)})</span>}
      {d != null && <Delta d={d} digits={1} />}
    </span>
  );
}

function Delta({ d, digits }: { d: number; digits: number }) {
  return (
    <span className="tabular ml-1 text-[10px]" style={{ color: d > 0 ? "var(--good)" : "var(--critical)" }}>
      {signed(d, digits)}
    </span>
  );
}
