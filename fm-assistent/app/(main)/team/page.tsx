import Link from "next/link";
import { activeSave, analyze, competitionName, focusOf, goalsOn, pctOn, totalOf, xiStrength, type Analysis, type SlotComparison } from "@/lib/fm";
import { MIN_FAMILIARITY, explain, type Reason } from "@/lib/scoring";
import { FOCUS, HORIZON, growthOf, stuck, type Growth } from "@/lib/potential";
import { otherPhase, phaseGap, roleOptions } from "@/lib/tactic";
import { signals, type Signal } from "@/lib/signals";
import { attrLabel } from "@/lib/attributes";
import { nl, signed } from "@/lib/format";
import { RoleSelect } from "../controls";
import { Card, GrowthBar, GrowthTag, Reasons, Score, Stats, chip } from "../ui";
import { SquadMap } from "../graphics";
import { BenchRow } from "./bench";
import { TeamTabs } from "./tabs";
import { Pitch, type Phase } from "./pitch";

type View = "jouw" | "beste" | "later";

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const sp = await searchParams;
  const view: View = sp.elf === "later" ? "later" : sp.elf === "beste" || !a.lineup ? "beste" : "jouw";
  const phase: Phase = sp.fase === "zonder" ? "zonder" : "met";
  const selected = a.comparisons.find((c) => String(c.plek.n) === sp.plek) ?? null;
  const xi = view === "jouw" ? a.lineup! : view === "later" ? a.futureXi : a.own.xi;

  const growth = new Map(a.rated.flatMap((r) => {
    const g = growthOf({ ca: r.p.ca, pa: r.p.pa, age: r.p.age, tier: r.p.growth_tier, loan: !!r.p.on_loan && r.kind !== "verhuurd" });
    return g ? [[r.p.uid, g] as const] : [];
  }));

  const href = (q: { elf?: View; fase?: Phase; plek?: number | null }) => {
    const u = new URLSearchParams({ elf: q.elf ?? view, fase: q.fase ?? phase });
    const plek = q.plek === undefined ? selected?.plek.n : q.plek;
    if (plek != null) u.set("plek", String(plek));
    return `/team?${u}`;
  };

  // Alleen in "jouw elf": waar laat je kwaliteit op de bank?
  const better = new Map<number, string>();
  const left = a.lineup ? xiStrength(a.own.xi) - xiStrength(a.lineup) : 0;
  if (view === "jouw") {
    a.comparisons.forEach((c, i) => {
      const best = a.own.xi[i];
      const inLineup = xi.some((x) => x.player?.uid === best.player?.uid);
      if (best.player && !inLineup && goalsOn(c.plek, (best.score ?? 0) - (xi[i].score ?? 0)) > 0.3) better.set(c.plek.n, best.player.name);
    });
  }

  const rated = a.comparisons
    .map((c, i) => ({ c, x: xi[i], goals: goalsOn(c.plek, (xi[i].score ?? 1) - c.median) }))
    .sort((x, y) => y.goals - x.goals);
  const strong = rated.filter((r) => r.goals > 0).slice(0, 3);
  const weak = rated.filter((r) => !strong.includes(r)).slice(-3).reverse();
  const compName = competitionName(a.competition.competition_id);
  const unsure = a.plekken.filter((p) => p.roleSource === "gepubliceerd" || p.roleSource === "onbekend");

  return (
    <div className="flex flex-col gap-2">
      <TeamTabs on="elf" />
      <Stats
        items={[
          { icon: "beker", label: "Jouw beste elf", value: <>{a.ownRank}e <span className="text-base font-normal text-[var(--text-secondary)]">van {a.clubs.length}</span></>, note: `in de ${compName}` },
          ...(a.lineup ? [{
            icon: "groei" as const, label: "Nog te winnen",
            value: left > 1 ? <>{nl(left, 0)} <span className="text-base font-normal text-[var(--text-secondary)]">goals per seizoen</span></> : "Niets",
            note: left > 1 ? "als je je beste elf opstelt" : "je opstelling is vrijwel je beste elf",
          }] : []),
          { icon: "ster", label: "Gemiddelde score", value: nl(avg(a.own.xi), 1), note: `beste elf, over ${HORIZON} jaar ${nl(avg(a.futureXi), 1)}` },
        ]}
      />

      <div className="grid items-start gap-3 lg:grid-cols-5">
        <section className="flex flex-col gap-2 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="seg">
            {a.lineup && <Link scroll={false} href={href({ elf: "jouw" })} className={chip(view === "jouw")}>Jouw opstelling</Link>}
            <Link scroll={false} href={href({ elf: "beste" })} className={chip(view === "beste")}>Beste elf</Link>
            <Link scroll={false} href={href({ elf: "later" })} className={chip(view === "later")}>Over {HORIZON} jaar</Link>
            </span>
            <span className="seg">
              <Link scroll={false} href={href({ fase: "met" })} className={chip(phase === "met")}>Met bal</Link>
              <Link scroll={false} href={href({ fase: "zonder" })} className={chip(phase === "zonder")}>Zonder bal</Link>
            </span>
          </div>
          <Pitch comparisons={a.comparisons} xi={xi} phase={phase} selected={selected?.plek.n ?? null} better={better} growth={growth} href={(n) => href({ plek: n })} />
          <p className="text-xs text-[var(--text-muted)]">
            {view === "later"
              ? "Verwachting met je huidige spelers: groei zoals in jouw save, PA als plafond, zonder huurlingen."
              : <>Kleur: <span className="text-[var(--good)]">top 25%</span> of <span className="text-[var(--critical)]">onderste 25%</span> van de basisspelers in de {compName}. Klik op een plek. Onder de score: hoe goed hij nu is en zijn maximum (PA, tot 200). <span className="text-[var(--series-4)]">Vast</span>: hij groeit niet verder, een nieuw contract kan dat veranderen.</>}
            {!a.isActiveTactic && a.lineupTactic && <> <strong className="text-[var(--critical)]">Je opstelling in de save past bij {a.lineupTactic}.</strong> Kies die links bij Tactiek als je die nu speelt.</>}
            {unsure.length > 0 && !selected && (
              <> Je save geeft de rol van {unsure.map((p) => p.label).join(", ")} niet prijs; {unsure.every((p) => p.roleSource === "gepubliceerd") ? "ik gebruik de rollen die bij deze tactiek horen" : "daar tellen de gewichten van de positie"}. Klopt er een niet, klik dan op die plek.</>
            )}
          </p>
        </section>

        <div className="flex flex-col gap-3 lg:col-span-2">
          {selected
            ? <SpotPanel a={a} growth={growth} c={selected} current={xi[a.comparisons.indexOf(selected)].player?.uid ?? null} close={href({ plek: null })} />
            : (
              <>
                <SpotList title="Sterkste punten" items={strong} a={a} href={(n) => href({ plek: n })} good />
                <SpotList title="Zwakste punten" items={weak} a={a} href={(n) => href({ plek: n })} />
              </>
            )}
        </div>
      </div>

      {view !== "later" && <BenchRow a={a} xi={xi} players={a.squad} growth={growth} compare={view === "jouw"} />}

      <div className="grid items-start gap-3 lg:grid-cols-5">
        <div className="lg:col-span-3"><Signals items={makeSignals(a)} href={(n) => href({ plek: n })} /></div>
        <Card className="lg:col-span-2" title="Leeftijd en niveau" sub="Score op zijn beste rol. Vanaf 31 rekent de app met achteruitgang.">
          <SquadMap points={a.rated.flatMap((x) => (x.kind !== "verhuurd" && x.best?.plek && x.p.age != null
            ? [{ uid: x.p.uid, name: x.p.name, age: x.p.age, score: x.best.now, role: x.best.plek.label, starter: a.own.xi.some((s) => s.player?.uid === x.p.uid) }] : []))} />
        </Card>
      </div>
    </div>
  );
}

const avg = (xi: Analysis["own"]["xi"]) => {
  const s = xi.flatMap((x) => (x.score != null ? [x.score] : []));
  return s.reduce((t, v) => t + v, 0) / (s.length || 1);
};

type Item = { c: SlotComparison; x: Analysis["own"]["xi"][number]; goals: number };

function reasonsFor(a: Analysis, item: Item): Reason[] {
  return explain(item.x.player?.attributes, a.norms[item.c.plek.group] ?? {}, item.c.plek.group, item.c.plek.role);
}

function SpotList({ title, items, a, href, good }: { title: string; items: Item[]; a: Analysis; href: (n: number) => string; good?: boolean }) {
  return (
    <Card title={title}>
      {items.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Geen plek boven het gemiddelde van de competitie.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((it) => {
          const why = reasonsFor(a, it).filter((r) => (good ? r.goals > 0.15 : r.goals < -0.15)).slice(0, 2);
          return (
            <li key={it.c.plek.n}>
              <Link href={href(it.c.plek.n)} scroll={false} className="tile flex items-center gap-3 px-3 py-1.5">
                <span className="display w-[4.8rem] shrink-0 text-[13px] font-semibold leading-tight">{it.c.plek.label}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{it.x.player?.name ?? "Niemand met genoeg positiekennis"}</span>
                  {why.length > 0 && (
                    <span className="block truncate text-xs text-[var(--text-secondary)]">
                      {why.map((r) => `${attrLabel(r.key)} ${nl(r.value)} (gem. ${nl(r.norm)})`).join(", ")}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <Score value={it.x.score} pct={pctOn(it.c, it.x.score)} />
                  <span className="tabular block text-[11px] text-[var(--text-muted)]" title="Doelsaldo per seizoen tegenover een gemiddelde basisspeler in de competitie">{signed(it.goals)} goals</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Alles over één plek: wie kan hier spelen, waarom, en welke rol het is. */
function SpotPanel({ a, c, growth, current, close }: { a: Analysis; growth: Map<number, Growth>; c: SlotComparison; current: number | null; close: string }) {
  const { plek } = c;
  const focus = focusOf(a.save);
  const list = a.rated
    .filter((r) => r.spots.has(plek.n))
    .map((r) => ({ r, s: r.spots.get(plek.n)!, total: totalOf(r, r.spots.get(plek.n)!, focus) }))
    .sort((x, y) => y.total - x.total);
  const player = a.rated.find((r) => r.p.uid === current);
  const other = otherPhase(plek);
  return (
    <Card
      title={`${plek.label}${plek.role ? `: ${plek.role}` : ""}`}
      right={<Link href={close} scroll={false} className="text-xs text-[var(--accent)] hover:underline">Sluiten</Link>}
      sub={other ? `Zonder bal ${other}${plek.oopRole ? ` (${plek.oopRole})` : ""}` : plek.oopRole ? `Zonder bal ${plek.oopRole}` : undefined}
    >
      {list.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">Niemand heeft hier positiekennis {MIN_FAMILIARITY} of hoger.</p> : (
        <table className="dt">
          <thead><tr><th>Speler</th><th className="num">Nu</th><th className="num">Over {HORIZON} jr</th><th className="num">Maximum</th><th className="num">Groei</th></tr></thead>
          <tbody>
            {list.slice(0, 6).map(({ r, s }) => {
              const gap = phaseGap(r.p.positions, plek);
              const g = growth.get(r.p.uid);
              return (
                <tr key={r.p.uid} className={r.p.uid === current ? "font-semibold" : ""}>
                  <td className="max-w-52 truncate">
                    <Link href={`/speler/${r.p.uid}`} className="hover:text-[var(--accent)] hover:underline">{r.p.name}</Link>
                    <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                      {r.p.age}{r.kind === "verhuurd" ? " · verhuurd" : r.p.on_loan ? " · huur" : ""}
                      {gap ? ` · ${gap}` : ""}
                    </span>
                  </td>
                  <td className="num"><Score value={s.now} pct={pctOn(c, s.now)} /></td>
                  <td className="num">{r.p.on_loan && r.kind !== "verhuurd" ? <span className="text-[var(--text-muted)]">weg</span> : <Score value={s.future} pct={pctOn(c, s.future)} />}</td>
                  <td className="num">{g ? <span className="inline-flex items-center gap-1.5"><GrowthBar g={g} className="w-10" /><span className="display tabular font-semibold">{g.pa}</span></span> : "–"}</td>
                  <td className="num">{g ? <GrowthTag g={g} /> : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Volgorde: focus {FOCUS[focus].label.toLowerCase()}. Gemiddelde basisspeler {nl(c.median, 1)}, top 25% vanaf {nl(c.p75, 1)}.
        Staat er een positie met een getal achter een naam, dan kent hij die nog niet goed.
      </p>
      {player && (
        <div className="mt-3 border-t border-[var(--border)] pt-2">
          <h3 className="mb-1 text-xs font-semibold">Waarom {player.p.name} deze score heeft</h3>
          <Reasons reasons={explain(player.p.attributes, a.norms[plek.group] ?? {}, plek.group, plek.role)} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
        <Link href={`/scouting?rol=${encodeURIComponent(a.roles.find((r) => r.plekken.includes(plek))!.key)}`} className="btn-primary">Gescoute spelers voor deze plek</Link>
        {a.tactic && plek.roleSource !== "save" && (
          <RoleSelect tactic={a.tactic.name} n={plek.n} value={plek.roleSource === "zelf" ? plek.role! : ""} options={roleOptions(plek.ip)} />
        )}
      </div>
    </Card>
  );
}

function makeSignals(a: Analysis): Signal[] {
  return signals({
    today: a.save.in_game_date ?? new Date().toISOString().slice(0, 10),
    players: a.rated.map((r) => ({
      uid: r.p.uid, name: r.p.name, age: r.p.age, kind: r.kind, onLoan: !!r.p.on_loan && r.kind !== "verhuurd", loanEnd: r.p.loan_end,
      contractEnd: r.p.contract_end, minutes: r.stats?.minutes ?? 0, spots: r.spots,
      stuck: r.p.ca != null && r.p.pa != null && stuck(r.p.ca, r.p.pa, r.p.growth_tier), sharpness: r.p.sharpness == null ? null : r.p.sharpness / 100,
    })),
    spots: a.comparisons.map((c, i) => ({
      n: c.plek.n, label: c.plek.label, code: c.plek.code, p25: c.p25, median: c.median,
      starter: a.own.xi[i].player?.uid ?? null, starterScore: a.own.xi[i].score,
    })),
    wage: a.finances?.wage_budget && a.finances.wage_payroll ? { budget: a.finances.wage_budget, payroll: a.finances.wage_payroll } : null,
  });
}

const LEVEL = { nu: "var(--critical)", "let op": "var(--series-4)", kans: "var(--good)" };

function Signals({ items, href }: { items: Signal[]; href: (n: number) => string }) {
  if (!items.length) return null;
  const row = (s: Signal, i: number) => (
    <li key={i} className="tile flex items-center gap-3 px-3 py-2 text-sm" style={{ boxShadow: `inset 3px 0 0 ${LEVEL[s.level]}` }}>
      <span className="w-14 shrink-0 rounded-full py-0.5 text-center text-[11px] font-semibold" style={{ color: LEVEL[s.level], background: `color-mix(in srgb, ${LEVEL[s.level]} 15%, transparent)` }}>{s.level}</span>
      <span className="min-w-0">
        <Link scroll={s.uid != null} href={s.uid != null ? `/speler/${s.uid}` : s.spot != null ? href(s.spot) : "/plan"} className="font-medium hover:text-[var(--accent)] hover:underline">{s.title}</Link>
        <span className="block text-xs text-[var(--text-secondary)]">{s.text}</span>
      </span>
    </li>
  );
  return (
    <Card title="Aandachtspunten">
      <ul className="flex flex-col gap-2">{items.slice(0, 5).map(row)}</ul>
      {items.length > 5 && (
        <details>
          <summary className="cursor-pointer pt-2 text-xs text-[var(--accent)]">Nog {items.length - 5} tonen</summary>
          <ul className="mt-2 flex flex-col gap-2">{items.slice(5).map((s, i) => row(s, i + 5))}</ul>
        </details>
      )}
    </Card>
  );
}
