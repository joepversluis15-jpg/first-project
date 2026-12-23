import Link from "next/link";
import { notFound } from "next/navigation";
import { activeSave, analyze, competitionName, pctOn, playerHistory } from "@/lib/fm";
import { bestShownGroup, buildTimeline, shownAttributes, shownGroups, showValue } from "@/lib/history";
import { attrLabel } from "@/lib/attributes";
import { GROUP_LABEL, WEIGHTS, explain, rangeScore } from "@/lib/scoring";
import { categoryAxes, countingAxes } from "@/lib/profile";
import { PlayerRadar } from "../../graphics";
import { HORIZON, ceilingCa } from "@/lib/potential";
import { people } from "@/lib/people";
import { loadScouted } from "@/lib/scouted";
import { output } from "@/lib/output";
import { nl, shortDate, signed } from "@/lib/format";
import { Attr, Card, Reasons, Ring, Score, Table, button } from "../../ui";
import { Growth, type GrowthPoint } from "./growth";

export default async function SpelerPage({ params }: PageProps<"/speler/[uid]">) {
  const uid = Number((await params).uid);
  if (!Number.isInteger(uid)) notFound();
  const save = (await activeSave())!;
  const [{ rows, current, own }, a, scouted] = await Promise.all([playerHistory(save, uid), analyze(save), loadScouted(save)]);
  if (!rows.length && !current) notFound();

  const all = a ? people(a, scouted) : null;
  const person = all ? [...all.own, ...all.scouted].find((p) => p.uid === uid) ?? null : null;
  const rated = a?.rated.find((r) => r.p.uid === uid) ?? null;
  const levels = a && person ? a.roles.flatMap((role) => { const l = person.level(role); return l?.fits ? [{ role, l }] : []; }).sort((x, y) => y.l.now - x.l.now) : [];
  const top = levels[0];

  const timeline = buildTimeline(rows);
  const latest = timeline.at(-1);
  const positions = person?.positions ?? current?.natural_positions ?? [];
  const groups = shownGroups(timeline, positions);
  const best = top?.role.group ?? bestShownGroup(timeline, groups, positions);
  const key = new Set(best ? Object.keys(WEIGHTS[best]) : []);
  const attrs = shownAttributes(timeline, best === "GK").sort((x, y) => Number(key.has(y)) - Number(key.has(x)));

  // Groei op zijn beste rol: gemeten punten, plus de verwachting.
  const points: GrowthPoint[] = best ? timeline.flatMap((s) => {
    const r = rangeScore(s.attributes, best, top?.role.role);
    return r ? [{ t: Date.parse(s.in_game_date), score: r.mid }] : [];
  }) : [];
  const last = points.at(-1);
  if (last && top?.l.future != null && !(rated?.p.on_loan && rated.kind !== "verhuurd")) {
    // Verschil optellen: de rolscore kan een aftrek voor positiekennis bevatten, de meting niet.
    last.expected = last.score;
    points.push({ t: last.t + HORIZON * 365.25 * 864e5, expected: last.score! + top.l.future - top.l.now });
  }

  // Alleen tegenover spelers op dezelfde positie: FM geeft DM's en verdedigers structureel andere cijfers dan spitsen.
  const ratings = a?.rated.filter((r) => r.p.uid !== uid && r.best?.group === best).map((r) => r.stats).filter((s) => s && s.minutes >= 450 && s.rating != null).map((s) => s!.rating!) ?? [];
  const lines = output(rated?.stats ?? null, best === "GK", ratings.length >= 2 ? ratings.reduce((x, y) => x + y, 0) / ratings.length : null);
  const st = rated?.stats;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <Link href={own ? "/selectie" : "/scouting"} className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">← {own ? "Selectie" : "Scouting"}</Link>
          <h1 className="display text-[34px] font-semibold leading-tight">{current?.name ?? latest!.name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {[current?.age != null && `${current.age} jaar`, current?.club_name ?? latest?.club_name, positions.join(", ")].filter(Boolean).join(" · ")}
          </p>
        </div>
        {top && a && (
          <dl className="flex gap-2">
            <Ring label={`${top.role.label} nu`} value={top.l.now} pct={pctOn(a.comparisons.find((x) => x.plek === top.role.plekken[0])!, top.l.now)} />
            <Ring label={`Over ${HORIZON} jr`} value={top.l.future} pct={top.l.future != null ? pctOn(a.comparisons.find((x) => x.plek === top.role.plekken[0])!, top.l.future) : null} hint="Potentie onbekend" />
          </dl>
        )}
        {person && <Link href={`/vergelijk?a=${uid}${top ? `&rol=${encodeURIComponent(top.role.key)}` : ""}`} className={button}>Vergelijk met…</Link>}
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2">
        {top && a && person && (
          <Card title="Tegenover de competitie" sub={`Als ${GROUP_LABEL[top.role.group].toLowerCase()}, tegenover ${a.groupScores[top.role.group]?.length ?? 0} basisspelers in de ${competitionName(a.competition.competition_id)}`}>
            <PlayerRadar profile={categoryAxes(person.attributes, a.league[top.role.group], top.role.group)} counting={countingAxes(person.attributes, a.league[top.role.group], top.role.group, top.role.role)} />
          </Card>
        )}
        <Card title="Score per rol in je tactiek">
          {levels.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Hij speelt geen positie uit je tactiek, of er zijn te weinig attributen bekend.</p> : (
            <Table>
              <thead><tr><th>Rol</th><th className="num">Nu</th><th className="num">Over {HORIZON} jr</th></tr></thead>
              <tbody>
                {levels.map(({ role, l }) => {
                  const c = a!.comparisons.find((x) => x.plek === role.plekken[0])!;
                  return (
                    <tr key={role.key}>
                      <td><span className="font-medium">{role.label}</span> <span className="text-xs text-[var(--text-muted)]">{role.role}</span></td>
                      <td className="num"><Score value={l.now} pct={pctOn(c, l.now)} /></td>
                      <td className="num">{l.future != null ? <Score value={l.future} pct={pctOn(c, l.future)} /> : "?"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          {top && a && person && (
            <div className="mt-3 border-t border-[var(--border)] pt-2">
              <h3 className="mb-1 text-xs font-semibold">Waarom, als {top.role.label}</h3>
              <Reasons reasons={explain(person.attributes, a.norms[top.role.group] ?? {}, top.role.group, top.role.role)} max={6} />
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-3 md:col-span-2 md:grid md:grid-cols-2 md:items-start">
          <Card
            title="Groei"
            sub={rated ? `CA ${rated.p.ca ?? "–"}, verwacht ${rated.projectedCa ?? "–"} over ${HORIZON} jaar, ${rated.p.pa != null && rated.p.growth_tier && ceilingCa(rated.p.pa, rated.p.growth_tier) < rated.p.pa ? `plafond nu ${Math.max(rated.p.ca ?? 0, ceilingCa(rated.p.pa, rated.p.growth_tier))}, ` : ""}PA ${rated.p.pa ?? "–"}` : "Volgens de sterren van je scouts"}
          >
            {points.length > 1 ? (
              <>
                <Growth points={points} />
                <p className="text-xs text-[var(--text-muted)]">Score als {top?.role.label ?? (best && GROUP_LABEL[best])}. Lijn is gemeten{points.at(-1)!.score == null && ", streeplijn is de verwachting"}.</p>
              </>
            ) : <p className="text-sm text-[var(--text-secondary)]">Nog maar één meting en geen bekende potentie. Groei zie je na de volgende sync of scan.</p>}
          </Card>
          {st && st.minutes > 0 && (
            <Card title="Dit seizoen" sub={`${st.starts} keer basis, ${st.subs} keer ingevallen, ${nl(st.minutes)} minuten`}>
              {lines.length ? <ul className="flex flex-col gap-1 text-sm">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
                : <p className="text-sm text-[var(--text-secondary)]">{st.minutes < 450 ? "Nog te weinig minuten voor een oordeel." : "Geen opvallende cijfers."}</p>}
            </Card>
          )}
        </div>
      </div>

      {timeline.length > 0 && (
        <details className="card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">Alle attributen en metingen</summary>
          <div className="mt-2">
            <Table>
              <thead>
                <tr><th>Attribuut</th>{timeline.map((s) => <th key={s.in_game_date + s.source} className="num">{shortDate(s.in_game_date)}{s.source === "scout" && " (scout)"}</th>)}</tr>
              </thead>
              <tbody>
                {attrs.map((k) => (
                  <tr key={k}>
                    <td className={key.has(k) ? "font-semibold" : "text-[var(--text-secondary)]"}>{attrLabel(k)}</td>
                    {timeline.map((s) => {
                      const v = s.attributes[k];
                      const d = s.deltas[k];
                      return (
                        <td key={s.in_game_date + s.source} className="num">
                          {typeof v === "number" ? <Attr v={v} /> : showValue(v)}
                          {d != null && <span className="tabular ml-1 text-[10px]" style={{ color: d > 0 ? "var(--good)" : "var(--critical)" }}>{signed(d, 0)}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </Table>
            {best && <p className="mt-1 text-xs text-[var(--text-muted)]">Vet telt mee voor de score als {GROUP_LABEL[best]}.</p>}
          </div>
        </details>
      )}
    </div>
  );
}
