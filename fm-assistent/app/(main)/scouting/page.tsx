import Link from "next/link";
import { activeSave, analyze, focusOf, pctOn } from "@/lib/fm";
import { loadScouted, priceOf, rateScout, starterOn } from "@/lib/scouted";
import { countingAxes } from "@/lib/profile";
import { parseMoney } from "@/lib/verdict";
import { GROUP_LABEL, WEIGHTS, roleWeights } from "@/lib/scoring";
import { FOCUS } from "@/lib/potential";
import { attrLabel } from "@/lib/attributes";
import { money, shortDate } from "@/lib/format";
import { Card, chip } from "../ui";
import { Upload } from "./upload";
import { Cards } from "./cards";
import type { CardData, RoleSpot } from "./types";

/** Alle attributen die ergens meetellen: alleen die hoeven te kloppen. */
const KEYS = [...new Set(Object.values(WEIGHTS).flatMap((w) => Object.keys(w)))];

export default async function ScoutingPage({ searchParams }: PageProps<"/scouting">) {
  const save = (await activeSave())!;
  const [a, scouted, sp] = await Promise.all([analyze(save), loadScouted(save), searchParams]);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;

  const f = a.finances;
  const plan = { out: save.settings.plan?.out ?? [], in: (save.settings.plan?.in ?? []).filter((id) => scouted.some((s) => s.id === id)) };
  const roles = a.roles.map((r): RoleSpot => {
    const { plek, x } = starterOn(a, r);
    const p = x.player;
    return {
      key: r.key, label: r.label, title: r.role ?? GROUP_LABEL[r.group],
      seek: Object.entries(roleWeights(r.group, r.role)).sort((x, y) => y[1] - x[1]).slice(0, 4).flatMap(([k]) => { const norm = a.norms[r.group]?.[k]; return norm == null ? [] : [{ label: attrLabel(k), norm: Math.round(norm) }]; }),
      // Een huurling kun je niet verkopen: dan alleen zijn salaris.
      starter: p && { uid: p.uid, name: p.name, now: x.score, pct: pctOn(a.comparisons.find((c) => c.plek === plek)!, x.score), wage: p.wage, value: p.on_loan ? 0 : p.transfer_value, onLoan: p.on_loan === true },
    };
  });
  const squad = new Map(a.squad.map((p) => [p.uid, p]));
  /** Jouw speler en hij op dezelfde attributen, alleen wat van allebei bekend is. */
  const radar = (theirs: (typeof scouted)[number]["attributes"], role: (typeof a.roles)[number], uid: number | undefined) => {
    const axes = (attrs: Parameters<typeof countingAxes>[0]) => countingAxes(attrs, a.league[role.group], role.group, role.role);
    const him = axes(theirs), mine = axes(uid != null ? squad.get(uid)?.attributes : null);
    const both = him.filter((x) => mine.some((y) => y.key === x.key));
    return both.length >= 3 ? { him: both, mine: both.map((x) => mine.find((y) => y.key === x.key)!) } : { him, mine: null };
  };

  const cards = scouted.map((s): CardData => {
    const price = priceOf(s);
    return {
      id: s.id, uid: s.player_uid, name: s.name, age: s.currentAge, club: s.club, positions: s.codes.join(", "),
      caStars: s.ca_stars, paStars: s.pa_stars, shortlist: s.shortlist, note: s.my_note ?? "",
      price: price.text, amount: price.amount, wage: s.info?.wage != null ? money(s.info.wage) : s.wage_text, wageAmount: s.info?.wage ?? parseMoney(s.wage_text), inPlan: plan.in.includes(s.id), contractEnd: s.info?.contract_end ?? null, seen: s.updated_at,
      ratings: rateScout(s, a).map((r) => ({
        key: r.role.key, label: r.role.label, now: r.now, low: r.low, high: r.high, future: r.future, total: r.total, pct: r.pct,
        futurePct: r.future == null ? null : pctOn(a.comparisons.find((c) => c.plek === r.role.plekken[0])!, r.future),
        coverage: r.coverage, verdict: r.verdict, starter: r.starter?.name ?? null, starterUid: r.starter?.uid ?? null, goals: r.goals, missing: r.missing, reasons: r.reasons.slice(0, 5), radar: radar(s.attributes, r.role, r.starter?.uid),
      })),
      facts: [
        ...(s.info?.contract_end ? [] : [["Contract tot", s.contract_text ?? "onbekend"] as [string, string]]),
        ...(s.recommendation ? [["Advies scout", s.recommendation] as [string, string]] : []),
        ["Bijgewerkt", shortDate(s.updated_at.slice(0, 10))],
      ],
      scoutNote: s.notes,
    };
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start gap-3">
        <div className="seg">
          <Link href="/scouting" className={chip(true)}>Gescoute spelers</Link>
          <Link href="/plan" className={chip(false)}>Transferplan</Link>
        </div>
        <div className="min-w-[20rem] flex-1"><Upload keys={KEYS.map((k) => ({ key: k, label: attrLabel(k) }))} /></div>
      </div>
      <Cards
        key={typeof sp.rol === "string" ? sp.rol : ""}
        cards={cards}
        roles={roles}
        plan={plan}
        money={{ budget: f?.transfer_budget ?? null, room: f?.wage_budget != null && f.wage_payroll != null ? f.wage_budget - f.wage_payroll : null }}
        initialRole={a.roles.some((r) => r.key === sp.rol) ? (sp.rol as string) : ""}
        focus={FOCUS[focusOf(save)].label.toLowerCase()}
      />
    </div>
  );
}
