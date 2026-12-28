import { activeSave, analyze, focusOf, pctOn } from "@/lib/fm";
import { endsSoon, shortfall, why } from "@/lib/replace";
import { loadScouted, priceOf, everyRole, hiddenRoles, laterOn, rateScout, starterOn, whyUnrated } from "@/lib/scouted";
import { countingAxes } from "@/lib/profile";
import { GROUP_LABEL, WEIGHTS, impactWeight, roleWeights } from "@/lib/scoring";
import { FOCUS } from "@/lib/potential";
import { attrLabel } from "@/lib/attributes";
import { posName, positionNames } from "@/lib/tactic";
import { money, shortDate } from "@/lib/format";
import { Card } from "../ui";
import { Cards } from "./cards";
import type { CardData, Need, RoleSpot } from "./types";

/** Alle attributen die ergens meetellen: alleen die hoeven te kloppen. */
const KEYS = [...new Set(Object.values(WEIGHTS).flatMap((w) => Object.keys(w)))];

export default async function ScoutingPage({ searchParams }: PageProps<"/scouting">) {
  const save = (await activeSave())!;
  const [a, scouted, sp] = await Promise.all([analyze(save), loadScouted(save), searchParams]);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;

  const plan = { out: save.settings.plan?.out ?? [], in: (save.settings.plan?.in ?? []).filter((id) => scouted.some((s) => s.id === id)) };
  // Hier staan posities, geen rolnamen: de MC-plek met de rol Attacking Midfielder is gewoon CM.
  const names = positionNames(a.roles);
  const order = [...names.keys()];
  const roles = [...a.roles].sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key)).map((r): RoleSpot => {
    const { plek, x } = starterOn(a, r);
    const p = x.player, then = laterOn(a, r), league = a.comparisons.find((c) => c.plek === plek)!;
    return {
      key: r.key, label: names.get(r.key)!, title: r.role ?? GROUP_LABEL[r.group],
      seek: Object.entries(roleWeights(r.group, r.role)).sort((x, y) => y[1] - x[1]).slice(0, 4).flatMap(([k]) => { const norm = a.norms[r.group]?.[k]; return norm == null ? [] : [{ label: attrLabel(k), norm: Math.round(norm) }]; }),
      starter: p && { uid: p.uid, name: p.name, now: x.score, pct: pctOn(league, x.score) },
      later: then.player && { name: then.player.name, score: then.score, pct: pctOn(league, then.score) },
      top: league.p75,
    };
  });
  const needs = a.plekken.map((plek, i): Need => {
    const key = a.roles.find((r) => r.plekken.includes(plek))!.key, twin = a.plekken.some((q) => q !== plek && a.roles.find((r) => r.plekken.includes(q))!.key === key);
    const now = a.own.xi[i], later = a.futureXi[i], league = a.comparisons[i], p = now.player;
    const side = (x: typeof now) => (x.player && x.score != null ? { uid: x.player.uid, name: x.player.name, score: x.score, pct: pctOn(league, x.score) } : null);
    // Zijn eigen verloop, niet dat van wie hem opvolgt.
    const own = p ? a.rated.find((q) => q.p.uid === p.uid)?.spots.get(plek.n)?.future ?? null : null;
    return {
      n: plek.n, role: key, label: `${names.get(key)}${twin ? { L: " links", R: " rechts" }[plek.ipSide] ?? " midden" : ""}`, title: plek.role ?? GROUP_LABEL[plek.group], age: p?.age ?? null, contractEnd: p?.contract_end ?? null, top: league.p75,
      now: side(now), later: side(later),
      goals: shortfall(now.score, later.score, league.p75, impactWeight(plek.group, plek.role), focusOf(save)),
      why: { loan: p?.on_loan === true, ...why({ today: save.in_game_date, now: now.score, later: own, pct: pctOn(league, now.score), onLoan: p?.on_loan === true, loanUntil: p?.loan_end ?? null, contractEnd: p?.contract_end ?? null, leaves: endsSoon(p?.contract_end ?? null, save.in_game_date) }) },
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
      id: s.id, uid: s.player_uid, name: s.name, age: s.currentAge, club: s.club, positions: s.codes.map(posName).join(", "),
      caStars: s.ca_stars, paStars: s.pa_stars, shortlist: s.shortlist, note: s.my_note ?? "",
      price: price.text, amount: price.amount, wage: s.info?.wage != null ? money(s.info.wage) : s.wage_text, inPlan: plan.in.includes(s.id), contractEnd: s.info?.contract_end ?? null, seen: s.updated_at,
      ratings: rateScout(s, a).map((r) => ({
        key: r.role.key, slot: r.plek.slot, label: names.get(r.role.key)!, now: r.now, low: r.low, high: r.high, future: r.future, total: r.total, pct: r.pct,
        futurePct: r.future == null ? null : pctOn(a.comparisons.find((c) => c.plek === r.role.plekken[0])!, r.future),
        coverage: r.coverage, verdict: r.verdict, gainNow: r.gainNow, gainLater: r.gainLater, starter: r.starter?.name ?? null, starterUid: r.starter?.uid ?? null, goals: r.goals, missing: r.missing, reasons: r.reasons.slice(0, 5), radar: radar(s.attributes, r.role, r.starter?.uid),
      })),
      facts: [
        ...(s.info?.contract_end ? [] : [["Contract tot", s.contract_text ?? "onbekend"] as [string, string]]),
        ...(s.recommendation ? [["Advies scout", s.recommendation] as [string, string]] : []),
        ["Bijgewerkt", shortDate(s.updated_at.slice(0, 10))],
      ],
      scoutNote: s.notes, unrated: whyUnrated(s, a), off: hiddenRoles(s, a).map((r) => ({ slot: r.plekken[0].slot, label: names.get(r.key)! })), every: everyRole(s, a).map((r) => ({ ...r, label: names.get(r.key)! })),
    };
  });

  return (
      <Cards
        key={`${save.id}|${typeof sp.rol === "string" ? sp.rol : ""}`}
        keys={KEYS.map((k) => ({ key: k, label: attrLabel(k) }))}
        cards={cards}
        roles={roles}
        needs={needs}
        plan={plan}
        initialRole={a.roles.some((r) => r.key === sp.rol) ? (sp.rol as string) : ""}
        focus={FOCUS[focusOf(save)].label.toLowerCase()}
      />
  );
}
