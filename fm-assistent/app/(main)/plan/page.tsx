import Link from "next/link";
import { activeSave, analyze } from "@/lib/fm";
import { loadScouted, priceOf, rateScout } from "@/lib/scouted";
import { planOwn, planScout } from "@/lib/people";
import { planEffect, spare, type PlanSide } from "@/lib/plan";
import { money, nl, signed } from "@/lib/format";
import { Card, Table, chip } from "../ui";
import { AddSelect, MoveButton } from "./edit";

export default async function PlanPage() {
  const save = (await activeSave())!;
  const [a, scouted] = await Promise.all([analyze(save), loadScouted(save)]);
  if (!a) return <Card>Geen competitiedata gevonden. Klik op Sync om je save opnieuw in te lezen.</Card>;

  const own = planOwn(a);
  // Zelfde uitgangspunt als het Teamscherm: je beste elf van nu.
  const current = new Map(a.own.xi.flatMap((x, i) => (x.player ? [[x.player.uid, i] as const] : [])));
  const byUid = new Map([...a.squad, ...a.loanedOut].map((p) => [p.uid, p]));
  // Wie al weg is of al gehaald, valt vanzelf uit het plan.
  const out = (save.settings.plan?.out ?? []).filter((u) => byUid.has(u));
  const inn = (save.settings.plan?.in ?? []).filter((id) => scouted.some((s) => s.id === id));
  const plan = { out, in: inn };
  const buys = inn.map((id) => scouted.find((s) => s.id === id)!);
  const incoming = buys.map(planScout);
  const e = planEffect(own, new Set(out), incoming, a.plekken, current);
  const now = e.after.strength - e.before.strength;
  const later = e.afterLater.strength - e.beforeLater.strength;

  const f = a.finances;
  const sold = out.map((u) => byUid.get(u)!);
  const income = sold.reduce((t, p) => t + (p.on_loan && p.club_uid === save.managed_club_uid ? 0 : p.transfer_value ?? 0), 0);
  const spend = buys.reduce((t, s) => t + (priceOf(s).amount ?? 0), 0);
  const noPrice = buys.filter((s) => priceOf(s).amount == null);
  const noWage = buys.filter((s) => s.info?.wage == null);
  // Verhuurde spelers laten we buiten het salaris: wie wat betaalt staat niet in de sync.
  const wageOut = sold.filter((p) => a.squad.includes(p)).reduce((t, p) => t + (p.wage ?? 0), 0);
  const wageIn = buys.reduce((t, s) => t + (s.info?.wage ?? 0), 0);
  const roomBefore = f?.wage_budget != null && f.wage_payroll != null ? f.wage_budget - f.wage_payroll : null;
  const room = roomBefore != null ? roomBefore + wageOut - wageIn : null;

  // Wie jij nu opstelt, noemen we niet misbaar, ook al ziet de app iemand beters.
  const playing = new Set(a.lineup?.map((x) => x.player?.uid));
  const tips = spare(own, a.plekken, current).filter((p) => !out.includes(p.uid) && !playing.has(p.uid)).map((p) => byUid.get(p.uid)!)
    .filter((p) => p.team_slot === 0 && (p.age ?? 0) >= 21).sort((x, y) => (y.wage ?? 0) - (x.wage ?? 0)).slice(0, 5);
  const label = (s: (typeof scouted)[number]) => {
    const r = rateScout(s, a)[0];
    return `${s.name}${r ? ` · ${r.role.label} ${nl(r.now, 1)} · ${r.verdict.label.toLowerCase()}` : " · geen score"}`;
  };
  const free = scouted.filter((s) => !inn.includes(s.id));
  const active = out.length + inn.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="seg self-start">
        <Link href="/scouting" className={chip(false)}>Gescoute spelers</Link>
        <Link href="/plan" className={chip(true)}>Transferplan</Link>
      </div>

      <div className="grid items-start gap-3 md:grid-cols-2">
        <Card title="Weg">
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {sold.map((p) => (
              <li key={p.uid} className="flex items-baseline gap-2 py-1.5 text-sm">
                <Link href={`/speler/${p.uid}`} className="font-medium hover:underline">{p.name}</Link>
                <span className="text-xs text-[var(--text-muted)]">{money(p.transfer_value)} · {money(p.wage)} p/w</span>
                <span className="ml-auto"><MoveButton plan={{ ...plan, out: out.filter((u) => u !== p.uid) }} label="Toch houden" /></span>
              </li>
            ))}
          </ul>
          <AddSelect kind="out" plan={plan} label="Speler toevoegen die weggaat" groups={[
            { label: "Eerste elftal", options: a.squad.filter((p) => p.team_slot === 0 && !out.includes(p.uid)).map((p) => ({ value: String(p.uid), label: p.name })) },
            { label: "Jeugd en verhuurd", options: [...a.squad.filter((p) => p.team_slot !== 0), ...a.loanedOut].filter((p) => !out.includes(p.uid)).map((p) => ({ value: String(p.uid), label: p.name })) },
          ]} />
          {tips.length > 0 && (
            <div className="mt-3">
              <h3 className="text-xs font-semibold">Kun je missen</h3>
              <p className="text-xs text-[var(--text-muted)]">Niet in je opstelling of beste elf, nu of over drie jaar, en geen eerste reserve. Hoogste salaris eerst.</p>
              <ul className="mt-1">
                {tips.map((p) => (
                  <li key={p.uid} className="flex items-baseline gap-2 py-1 text-xs">
                    <span>{p.name}</span><span className="text-[var(--text-muted)]">{p.age} · {money(p.wage)} p/w{(p.age === 29 || p.age === 30) && " · waarde zakt na zijn 30e"}</span>
                    <span className="ml-auto"><MoveButton plan={{ ...plan, out: [...out, p.uid] }} label="Weg" /></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card title="Erbij">
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {buys.map((s) => (
              <li key={s.id} className="flex items-baseline gap-2 py-1.5 text-sm">
                <span className="font-medium">{s.name}</span>
                <span className="text-xs text-[var(--text-muted)]">{priceOf(s).text ?? "prijs onbekend"}{s.info?.wage != null && ` · ${money(s.info.wage)} p/w`}</span>
                <span className="ml-auto"><MoveButton plan={{ ...plan, in: inn.filter((x) => x !== s.id) }} label="Toch niet" /></span>
              </li>
            ))}
          </ul>
          <AddSelect kind="in" plan={plan} label="Gescoute speler toevoegen" groups={[
            { label: "Shortlist", options: free.filter((s) => s.shortlist).map((s) => ({ value: s.id, label: label(s) })) },
            { label: "Alle gescoute spelers", options: free.filter((s) => !s.shortlist).map((s) => ({ value: s.id, label: label(s) })) },
          ]} />
        </Card>
      </div>

      {active ? (
        <Card title="Wat het oplevert">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Result label="Beste elf nu" value={`${signed(now)} doelsaldo`} good={now} />
            <Result label="Beste elf over 3 jaar" value={`${signed(later)} doelsaldo`} good={later} />
            <Result label="Transfers" value={`${income - spend >= 0 ? "+" : "−"}${money(Math.abs(income - spend))}`} good={income - spend} note={f?.transfer_budget != null ? `budget nu ${money(f.transfer_budget)}` : undefined} />
            <Result label="Ruimte in salaris per week" value={room == null ? "onbekend" : `${room < 0 ? "−" : ""}${money(Math.abs(room))}`} good={room ?? 0} note={roomBefore != null ? `nu ${roomBefore < 0 ? "−" : ""}${money(Math.abs(roomBefore))}` : undefined} />
          </dl>
          <Changes before={e.before} after={e.after} labels={a.plekken.map((p) => p.label)} />
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Schatting: verkoop tegen de waarde in de save, koop tegen de bovenkant van de vraagprijs, en een nieuwe speler verdient wat hij nu verdient (vaak vraagt hij meer).
            {noPrice.length > 0 && ` Prijs onbekend en niet meegeteld: ${noPrice.map((s) => s.name).join(", ")}.`}
            {noWage.length > 0 && ` Salaris onbekend en niet meegeteld: ${noWage.map((s) => s.name).join(", ")}.`}
            {" "}Je bestuur geeft vaak maar een deel van de opbrengst terug als budget.
          </p>
        </Card>
      ) : <p className="text-sm text-[var(--text-secondary)]">Zet spelers in Weg of Erbij om te zien wat dat doet met je beste elf en je salarisruimte. Er verandert niets in je save.</p>}
    </div>
  );
}

function Result({ label, value, good, note }: { label: string; value: string; good: number; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-[var(--text-muted)]">{label}</dt>
      <dd className="tabular text-lg font-semibold" style={{ color: good > 0.05 ? "var(--good)" : good < -0.05 ? "var(--critical)" : undefined }}>{value}</dd>
      {note && <dd className="text-xs text-[var(--text-muted)]">{note}</dd>}
    </div>
  );
}

function Changes({ before, after, labels }: { before: PlanSide; after: PlanSide; labels: string[] }) {
  const rows = labels.map((l, i) => ({ l, a: before.xi[i], b: after.xi[i] })).filter((r) => r.a.player?.uid !== r.b.player?.uid);
  if (!rows.length) return <p className="mt-3 text-sm text-[var(--text-secondary)]">Je beste elf blijft gelijk.</p>;
  return (
    <div className="mt-3">
      <Table>
        <thead><tr><th>Plek</th><th>Nu</th><th className="num" /><th>Na het plan</th><th className="num" /></tr></thead>
        <tbody>
          {rows.map(({ l, a, b }) => (
            <tr key={l}>
              <td>{l}</td>
              <td>{a.player?.name ?? "niemand"}</td><td className="num">{a.score != null ? nl(a.score, 1) : "–"}</td>
              <td className="font-medium">{b.player?.name ?? <span className="text-[var(--critical)]">niemand</span>}</td><td className="num">{b.score != null ? nl(b.score, 1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
