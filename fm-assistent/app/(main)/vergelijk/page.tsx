import Link from "next/link";
import { activeSave, analyze, competitionName, pctOn } from "@/lib/fm";
import { loadScouted } from "@/lib/scouted";
import { people, type Person } from "@/lib/people";
import { attrLines, better, conclusion, goalDiff, type Range } from "@/lib/compare";
import { attrLabel } from "@/lib/attributes";
import { GROUP_LABEL } from "@/lib/scoring";
import { nl, signed } from "@/lib/format";
import { Attr, Card, Ring, Table } from "../ui";
import { countingAxes } from "@/lib/profile";
import { Radar } from "../graphics";
import { Pick } from "./pick";

export default async function VergelijkPage({ searchParams }: PageProps<"/vergelijk">) {
  const save = (await activeSave())!;
  const [a, scouted, sp] = await Promise.all([analyze(save), loadScouted(save), searchParams]);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const all = people(a, scouted);
  const everyone = [...all.own, ...all.scouted];
  const find = (x: unknown) => everyone.find((p) => String(p.uid) === x) ?? null;
  const one = find(sp.a), two = find(sp.b);
  // Zonder gekozen rol: de rol waar de eerste speler het best past.
  const first = one ?? two;
  const role = a.roles.find((r) => r.key === sp.rol)
    ?? (first && a.roles.map((r) => ({ r, l: first.level(r) })).filter((x) => x.l?.fits).sort((x, y) => y.l!.now - x.l!.now)[0]?.r)
    ?? a.roles[0];
  const comparison = a.comparisons.find((c) => c.plek === role.plekken[0])!;
  const query = { a: one ? String(one.uid) : "", b: two ? String(two.uid) : "", rol: role.key };
  const groups = [
    { label: "Jouw spelers", options: all.own.map((p) => ({ value: String(p.uid), label: p.name })) },
    { label: "Gescout", options: all.scouted.map((p) => ({ value: String(p.uid), label: `${p.name} (${p.club ?? "zonder club"})` })) },
  ];
  const la = one?.level(role) ?? null, lb = two?.level(role) ?? null;

  // Alleen assen die van beide spelers bekend zijn.
  const axesOf = (p: Person | null) => countingAxes(p?.attributes, a.league[role.group], role.group, role.role);
  const xs = axesOf(one), ys = axesOf(two);
  const radar = [xs.filter((x) => ys.some((y) => y.key === x.key)), ys.filter((y) => xs.some((x) => x.key === y.key))];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Pick label="Speler 1" name="a" value={query.a} query={query} groups={groups} />
        <Pick label="Speler 2" name="b" value={query.b} query={query} groups={groups} />
        <Pick label="Als" name="rol" value={role.key} query={query} groups={[{ label: "Rollen in je tactiek", options: a.roles.map((r) => ({ value: r.key, label: `${r.label}${r.role ? ` (${r.role})` : ""}` })) }]} />
      </div>

      {!one || !two ? <p className="py-4 text-sm text-[var(--text-secondary)]">Kies twee spelers. Dat kunnen eigen spelers zijn, gescoute spelers, of een van elk.</p> : (
        <>
          <Card>
            <p className="text-base font-medium">
              {la && lb ? conclusion({ ...la, name: one.name }, { ...lb, name: two.name }) : `Van ${la ? two.name : one.name} zijn te weinig attributen bekend om te vergelijken.`}
            </p>
            {la && lb && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{two.name} in plaats van {one.name} als {role.role ?? GROUP_LABEL[role.group]}: ongeveer {signed(goalDiff(role.group, role.role, la, lb))} doelsaldo per seizoen, nu.</p>}
            {[[one, la], [two, lb]].map(([p, l]) => l && !(l as NonNullable<typeof la>).fits && (
              <p key={(p as Person).uid} className="mt-1 text-xs text-[var(--critical)]">{(p as Person).name} speelt deze positie nu niet; de score geldt pas als hij haar leert.</p>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-4">
              {([[one, la], [two, lb]] as const).map(([p, l]) => (
                <div key={p.uid}>
                  <Link href={`/speler/${p.uid}`} className="text-sm font-semibold hover:text-[var(--accent)] hover:underline">{p.name}</Link>
                  <div className="truncate text-xs text-[var(--text-muted)]">{[p.age && `${p.age} jaar`, p.club, p.positions.join(", ")].filter(Boolean).join(" · ")}</div>
                  <dl className="mt-3 flex gap-2">
                    <Ring label="Nu" value={l?.now} pct={l ? pctOn(comparison, l.now) : null} />
                    <Ring label="Over 3 jaar" value={l?.future} pct={l?.future != null ? pctOn(comparison, l.future) : null} hint="Potentie onbekend" />
                  </dl>
                  {l && l.low !== l.high && <p className="text-xs text-[var(--text-muted)]">Volgens je scouts tussen {nl(l.low, 1)} en {nl(l.high, 1)}</p>}
                </div>
              ))}
            </div>
          </Card>

          <div className="grid items-start gap-3 lg:grid-cols-2">
          <Card title="Over elkaar" sub={`De attributen die op deze rol het meest opleveren, tegenover de basisspelers in de ${competitionName(a.competition.competition_id)}`}>
            <Radar axes={radar[0]} other={radar[1]} names={[one.name, two.name]} />
          </Card>
          <Card title="Attributen die tellen" sub={`Voor ${role.role ?? GROUP_LABEL[role.group]}, belangrijkste eerst. Vet is zeker beter.`}>
            <Table>
              <thead><tr><th>Attribuut</th><th className="num">{one.name}</th><th className="num">{two.name}</th></tr></thead>
              <tbody>
                {attrLines(role.group, role.role, one.attributes, two.attributes).map((l) => (
                  <tr key={l.key}>
                    <td>{attrLabel(l.key)}</td>
                    <td className={`num ${l.better === "a" ? "font-bold" : ""}`}><Value r={l.a} /></td>
                    <td className={`num ${l.better === "b" ? "font-bold" : ""}`}><Value r={l.b} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          </div>

          <details className="card px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">Andere rollen, waarde en contract</summary>
            <div className="mt-2">
              <Table>
                <thead><tr><th /><th className="num">{one.name}</th><th className="num">{two.name}</th></tr></thead>
                <tbody>
                  {a.roles.map((r) => {
                    const x = one.level(r), y = two.level(r);
                    if (!x?.fits && !y?.fits) return null;
                    const b = better(x && { min: x.low, max: x.high }, y && { min: y.low, max: y.high });
                    return (
                      <tr key={r.key}>
                        <td>{r.label}</td>
                        <td className={`num ${b === "a" ? "font-bold" : ""}`}>{x?.fits ? nl(x.now, 1) : <span className="text-[var(--text-muted)]">speelt hij niet</span>}</td>
                        <td className={`num ${b === "b" ? "font-bold" : ""}`}>{y?.fits ? nl(y.now, 1) : <span className="text-[var(--text-muted)]">speelt hij niet</span>}</td>
                      </tr>
                    );
                  })}
                  <tr><td>Waarde of vraagprijs</td><td className="num">{one.facts.waarde}</td><td className="num">{two.facts.waarde}</td></tr>
                  <tr><td>Salaris per week</td><td className="num">{one.facts.salaris}</td><td className="num">{two.facts.salaris}</td></tr>
                  <tr><td>Contract tot</td><td className="num">{one.facts.contract}</td><td className="num">{two.facts.contract}</td></tr>
                </tbody>
              </Table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

function Value({ r }: { r: Range | null }) {
  if (!r) return <span className="font-normal text-[var(--text-muted)]">onbekend</span>;
  return r.min === r.max ? <Attr v={r.min} /> : <span className="tabular">{r.min}–{r.max}</span>;
}
