// Waarschuwingen en kansen die uit de selectie volgen. Zuivere functies, zodat ze te testen zijn.

export type SignalPlayer = {
  uid: number; name: string; age: number | null; kind: "eerste" | "jeugd" | "verhuurd";
  onLoan: boolean; loanEnd: string | null; contractEnd: string | null; minutes: number;
  /** zit tegen zijn verborgen groeiplafond, terwijl zijn PA nog ruimte laat */
  stuck?: boolean;
  /** match sharpness in procenten */
  sharpness?: number | null;
  /** nummer van de plek -> score nu en over drie seizoenen */
  spots: Map<number, { now: number; future: number }>;
};
export type SignalSpot = {
  n: number; label: string; code: string; p25: number; median: number;
  /** basisspeler in de beste elf */
  starter: number | null; starterScore: number | null;
};
export type Signal = {
  level: "nu" | "let op" | "kans";
  title: string;
  text: string;
  uid?: number;
  spot?: number;
};

const months = (from: string, to: string) => {
  const a = new Date(from), b = new Date(to);
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
};
const n1 = (x: number) => x.toFixed(1).replace(".", ",");
const when = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("nl-NL", { month: "long", year: "numeric" });

export function signals({ today, players, spots, wage }: {
  today: string; players: SignalPlayer[]; spots: SignalSpot[];
  wage: { budget: number; payroll: number } | null;
}): Signal[] {
  const out: Signal[] = [];
  const byUid = new Map(players.map((p) => [p.uid, p]));
  const starters = new Set(spots.map((s) => s.starter));
  const here = players.filter((p) => p.kind !== "verhuurd");

  // Reserves: elke reserve maar één keer gebruiken, anders dekt één speler drie plekken.
  const used = new Set<number>();
  const thin = new Map<string, { spot: SignalSpot; best: { name: string; score: number } | null }>();
  for (const spot of spots) {
    const [best] = here
      .filter((p) => !starters.has(p.uid) && !used.has(p.uid) && p.spots.has(spot.n))
      .map((p) => ({ p, score: p.spots.get(spot.n)!.now }))
      .sort((a, b) => b.score - a.score);
    if (best) used.add(best.p.uid);
    if (!best || best.score < spot.p25 - 1) {
      if (!thin.has(spot.code)) thin.set(spot.code, { spot, best: best ? { name: best.p.name, score: best.score } : null });
    }
  }
  for (const { spot, best } of thin.values()) {
    out.push({
      level: "let op", spot: spot.n, title: `Geen goede reserve voor ${spot.label}`,
      text: best ? `${best.name} scoort ${n1(best.score)}; een gemiddelde basisspeler in je competitie ${n1(spot.median)}.` : "Niemand anders kent deze positie goed genoeg.",
    });
  }

  for (const spot of spots) {
    const p = spot.starter != null ? byUid.get(spot.starter) : null;
    if (p?.onLoan) {
      out.push({ level: "let op", uid: p.uid, spot: spot.n, title: `${p.name} is gehuurd`, text: `Staat in je beste elf (${spot.label}) en vertrekt${p.loanEnd ? ` in ${when(p.loanEnd)}` : " na dit seizoen"}.` });
    }
  }

  for (const p of players) {
    if (p.onLoan || !p.contractEnd) continue;
    const left = months(today, p.contractEnd);
    const talent = (p.age ?? 99) <= 21 && spots.some((s) => (p.spots.get(s.n)?.future ?? 0) >= s.median);
    if (left <= 18 && (starters.has(p.uid) || talent)) {
      out.push({
        level: left <= 9 ? "nu" : "let op", uid: p.uid, title: `Contract van ${p.name} loopt af`,
        text: `Nog ${left} maanden (${when(p.contractEnd)}). ${starters.has(p.uid) ? "Hij staat in je beste elf." : "Talent met basisniveau over drie seizoenen."}${left <= 14 ? " Zijn waarde daalt nu al." : ""}`,
      });
    }
  }

  for (const p of players.filter((x) => x.kind === "verhuurd")) {
    const hit = spots
      .filter((s) => p.spots.has(s.n) && p.spots.get(s.n)!.now > (s.starterScore ?? 0) + 0.2)
      .sort((a, b) => p.spots.get(b.n)!.now - (b.starterScore ?? 0) - (p.spots.get(a.n)!.now - (a.starterScore ?? 0)))[0];
    if (hit) out.push({ level: "kans", uid: p.uid, spot: hit.n, title: `${p.name} is verhuurd maar beter`, text: `Als ${hit.label} ${n1(p.spots.get(hit.n)!.now)} tegen ${n1(hit.starterScore ?? 0)} voor je basisspeler.` });
  }

  const most = Math.max(0, ...here.map((p) => p.minutes));
  if (most >= 450) {
    for (const p of here) {
      if ((p.age ?? 99) > 21 || p.onLoan || p.minutes >= most * 0.25) continue;
      const hit = spots.filter((s) => p.spots.has(s.n) && p.spots.get(s.n)!.future >= s.median && p.spots.get(s.n)!.now >= s.p25 - 1.5)[0];
      if (hit) out.push({ level: "kans", uid: p.uid, spot: hit.n, title: `Geef ${p.name} minuten`, text: `${p.age} jaar en pas ${p.minutes} minuten. Kan als ${hit.code} naar ${n1(p.spots.get(hit.n)!.future)} groeien.` });
    }
  }

  // Aan zijn plafond groeit een speler niet meer, hoe goed je hem ook traint (gemeten in de save, zie docs/scoring.md).
  const capped = players.filter((p) => p.stuck && !p.onLoan && (p.age ?? 99) <= 23 && spots.some((s) => (p.spots.get(s.n)?.now ?? 0) >= s.p25 - 1.5));
  if (capped.length) {
    out.push({
      level: "kans", uid: capped.length === 1 ? capped[0].uid : undefined,
      title: capped.length === 1 ? `${capped[0].name} zit aan zijn groeiplafond` : `${capped.length} talenten zitten aan hun groeiplafond`,
      text: `${capped.length > 1 ? `${capped.map((p) => p.name).join(", ")}. ` : ""}Verder trainen helpt nu niet. Een nieuw contract geeft meestal een nieuwe worp voor het plafond.`,
    });
  }

  // Onder 80% sharpness speelt iemand alsof hij ruim 1 punt Pace en Acceleration mist (caiograco).
  const rusty = here.filter((p) => starters.has(p.uid) && p.sharpness != null && p.sharpness < 80);
  if (rusty.length) {
    out.push({
      level: "let op", uid: rusty.length === 1 ? rusty[0].uid : undefined, title: `${rusty.length === 1 ? `${rusty[0].name} mist` : `${rusty.length} spelers uit je beste elf missen`} wedstrijdritme`,
      text: `Sharpness: ${rusty.map((p) => `${p.name} ${Math.round(p.sharpness!)}%`).join(", ")}. Dat kost ruim 1 punt Pace en Acceleration. Geef minuten of een oefenduel.`,
    });
  }

  if (wage && wage.payroll > wage.budget) {
    const over = ((wage.payroll / wage.budget - 1) * 100).toFixed(0);
    out.push({ level: "let op", title: "Je zit boven je salarisbudget", text: `${over}% te hoog. Verkoop eerst spelers buiten je beste elf voordat je iemand haalt.` });
  }

  const order = { nu: 0, "let op": 1, kans: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
