import { activeSave, analyze, competitionName, focusOf, pctOn, totalOf, type Rated } from "@/lib/fm";
import { GROUP_LABEL, explain, retrainScore } from "@/lib/scoring";
import { FOCUS, ceilingCa } from "@/lib/potential";
import { trainingFocus } from "@/lib/training";
import { categoryAxes, countingAxes, distribution } from "@/lib/profile";
import { phaseGap } from "@/lib/tactic";
import { money, pct10k, shortDate, squadStatus } from "@/lib/format";
import { Card } from "../ui";
import { Players, type PlayerRow, type RoleScore } from "./players";

export default async function SelectiePage() {
  const save = (await activeSave())!;
  const a = await analyze(save);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;
  const focus = focusOf(save);
  const place = new Map((a.lineup ?? a.own.xi).map((x, i) => [x.player?.uid, a.plekken[i]]));
  const lineup = new Map((a.lineup ?? a.own.xi).map((x, i) => [x.player?.uid, a.plekken[i].label]));

  const toRow = (r: Rated): PlayerRow => {
    const { p } = r;
    const scores: Record<string, RoleScore> = {};
    const retrain: PlayerRow["retrain"] = {};
    for (const role of a.roles) {
      // Dezelfde rol op meer plekken: eerst waar hij staat, dan waar hij beide fases kent.
      const can = role.plekken.filter((k) => r.spots.has(k.n));
      const plek = can.find((k) => k === place.get(p.uid)) ?? can.find((k) => !phaseGap(p.positions, k)) ?? can[0];
      if (!plek) {
        const best = role.plekken.map((k) => retrainScore(p, k)).filter((x) => x != null).sort((x, y) => y.familiarity - x.familiarity)[0];
        if (best) retrain[role.key] = best;
        continue;
      }
      const s = r.spots.get(plek.n)!;
      const c = a.comparisons.find((x) => x.plek === plek)!;
      const gap = phaseGap(p.positions, plek);
      scores[role.key] = {
        now: s.now, future: s.future, total: totalOf(r, s, focus), pct: pctOn(c, s.now), futurePct: pctOn(c, s.future),
        reasons: explain(p.attributes, a.norms[plek.group] ?? {}, plek.group, plek.role).slice(0, 5),
        profile: categoryAxes(p.attributes, a.league[plek.group], plek.group),
        counting: countingAxes(p.attributes, a.league[plek.group], plek.group, plek.role),
        note: gap ? `Lage positiekennis: ${gap}` : null,
      };
    }
    const bestRole = r.best?.plek ? a.roles.find((x) => x.plekken.includes(r.best!.plek!))!.key : null;
    const training = r.kind === "verhuurd" ? null : trainingFocus(p.age, r.best?.group, p.attributes);
    const end = p.on_loan ? p.loan_end : p.contract_end;
    return {
      uid: p.uid, name: p.name, age: p.age, kind: r.kind, positions: (p.natural_positions ?? []).join(", "),
      spot: lineup.get(p.uid) ?? null, onLoan: !!p.on_loan && r.kind !== "verhuurd",
      scores, retrain, bestRole,
      outside: !bestRole && r.best ? { label: GROUP_LABEL[r.best.group], now: r.best.now, future: r.best.future, total: totalOf(r, r.best, focus) } : null,
      value: p.transfer_value, contractEnd: end, rating: r.stats && r.stats.minutes >= 90 ? r.stats.rating : null,
      ca: p.ca, pa: p.pa, projectedCa: r.projectedCa,
      ceiling: p.pa != null && p.growth_tier ? ceilingCa(p.pa, p.growth_tier) : null,
      facts: [
        ["Status", r.kind === "verhuurd" ? `Verhuurd aan ${p.club_name}` : p.on_loan ? `Gehuurd van ${p.loan_parent_club_name ?? "?"}` : squadStatus(p.squad_status)],
        [r.kind === "verhuurd" || p.on_loan ? "Huur tot" : "Contract tot", shortDate(end)],
        ["Waarde", money(p.transfer_value)],
        ["Salaris per week", money(p.wage)],
        ["Match sharpness", pct10k(p.sharpness)],
        ...(r.stats && r.stats.minutes > 0 ? [["Dit seizoen", `${r.stats.minutes} min · ${r.stats.goals} goals · ${r.stats.assists} assists${r.stats.rating ? ` · gem. ${r.stats.rating.toFixed(2).replace(".", ",")}` : ""}`] as [string, string]] : []),
        ...(training ? [["Trainingsfocus", `${training.focus}: ${training.why}`] as [string, string]] : []),
        ...(p.personality && p.personality.pressure <= 5 ? [["Let op", `Pressure ${p.personality.pressure}: presteert minder onder druk`] as [string, string]] : []),
        ...(p.personality && p.personality.professionalism <= 5 ? [["Let op", `Professionalism ${p.personality.professionalism}: groeit trager en presteert minder`] as [string, string]] : []),
      ],
    };
  };

  const roleInfo = (r: (typeof a.roles)[number]) => {
    const c = a.comparisons.find((x) => x.plek === r.plekken[0])!;
    return { group: GROUP_LABEL[r.group].toLowerCase(), spread: distribution(c.leagueScores, c.median) };
  };

  return (
    <Players
      rows={a.rated.filter((r) => r.best).map(toRow)}
      roles={a.roles.map((r) => ({ key: r.key, label: r.label, title: r.role ?? GROUP_LABEL[r.group], ...roleInfo(r) }))}
      competition={competitionName(a.competition.competition_id)}
      focus={FOCUS[focus].label.toLowerCase()}
    />
  );
}
