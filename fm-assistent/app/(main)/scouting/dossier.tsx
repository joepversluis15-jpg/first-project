"use client";

import Link from "next/link";
import { Fragment, useState, useTransition } from "react";
import { attrLabel } from "@/lib/attributes";
import { money, nl, signed } from "@/lib/format";
import { afterPurchase, type After } from "@/lib/market";
import { setPlan } from "../actions";
import { Radar } from "../graphics";
import { Fold, Reasons, Ring, button, chip, pctColor } from "../ui";
import { updateScouted } from "./actions";
import { EveryRole } from "./every-role";
import { TONE, last, month, type Budget, type CardData, type PlanIds, type RoleSpot } from "./types";

type Part = "rollen" | "tegenover" | "waarom" | "geld" | "rapport";
// Blijft staan als je een andere speler kiest: het dossier wordt per speler opnieuw opgebouwd.
let lastOpen: Part | null = "tegenover";

/** Alles over één gescoute speler op één rol. Er is één onderdeel tegelijk open. */
export function Dossier({ c, roleKey, onRole, spots, focus, budget, plan, onRemove }: {
  c: CardData; roleKey: string; onRole: (key: string) => void; spots: RoleSpot[]; focus: string; budget: Budget; plan: PlanIds; onRemove: () => void;
}) {
  const [open, setOpen] = useState<Part | null>(lastOpen);
  const [pending, start] = useTransition();
  const fold = (p: Part) => ({ open: open === p, onToggle: () => setOpen((lastOpen = open === p ? null : p)) });
  const r = c.ratings.find((x) => x.key === roleKey) ?? c.ratings[0];
  const starter = spots.find((s) => s.key === r.key)?.starter ?? null;
  const mine = starter ? last(starter.name) : null;
  const top = r.reasons.filter((x) => Math.abs(x.goals) >= 0.15).slice(0, 2).map((x) => `${attrLabel(x.key)} ${nl(x.value)}`).join(", ");
  const after = afterPurchase({ price: c.amount, wage: c.wageAmount, budget: budget.budget, room: budget.room, sale: starter });
  const fits = (x: After) => (x.budget == null || x.room == null ? null : x.budget >= 0 && x.room >= 0);
  const ok = fits(after.alone), swap = after.swap && fits(after.swap);
  const verdict = ok == null ? ["niet te zeggen", undefined] : ok ? ["past", "var(--good)"] : swap ? [`past als ${mine} weggaat`, "var(--series-4)"] : ["past niet", "var(--critical)"];
  return (
    <section className="card" aria-label={`Dossier van ${c.name}`}>
      <div className="px-3 py-2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-semibold leading-tight" title={c.name}>{c.name}</h2>
            <p className="text-xs text-[var(--text-muted)]">{[c.age && `${c.age} jaar`, c.club, c.positions].filter(Boolean).join(" · ")}</p>
          </div>
          <dl className="flex shrink-0 gap-1">
            <Ring small label="Nu" value={r.now} pct={r.pct} />
            <Ring small label="Over 3 jr" value={r.future} pct={r.futurePct} hint="Vul onder Rapport zijn sterren in" />
          </dl>
        </div>
        {c.ratings.length > 1 && (
          <div className="seg mt-1.5">
            {c.ratings.map((x) => <button key={x.key} type="button" aria-pressed={x.key === r.key} className={chip(x.key === r.key)} onClick={() => onRole(x.key)}>{x.label} <span className="tabular font-semibold" style={x.key === r.key ? undefined : { color: pctColor(x.pct) }}>{nl(x.now, 1)}</span></button>)}
          </div>
        )}
        <p className="mt-1.5 text-[13px]" title={`Weegt nu en later volgens je focus (${focus})`}>
          <strong style={{ color: TONE[r.verdict.tone] }}>{r.verdict.label}</strong>
          {mine && <span className="text-[var(--text-secondary)]"> als {r.label}: {signed(r.verdict.diff)} op {mine}</span>}
        </p>
        <dl className="mt-1.5 grid grid-cols-[1.45fr_1fr_1fr] gap-1.5 text-xs">
          {([["Prijs", c.price ?? "onbekend"], ["Salaris p/w", c.wageAmount != null ? money(c.wageAmount) : "onbekend"], ["Contract", month(c.contractEnd)]] as const).map(([k, v]) => (
            <div key={k} className="tile min-w-0 px-2 py-1"><dt className="text-[11px] text-[var(--text-muted)]">{k}</dt><dd className="tabular truncate font-semibold" title={v}>{v.replace(" - ", "–")}</dd></div>
          ))}
        </dl>
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={pending} className={`${c.inPlan ? "btn" : "btn-primary"} flex-1`} onClick={() => start(() => setPlan(plan.out, c.inPlan ? plan.in.filter((id) => id !== c.id) : [...plan.in, c.id]))}>{c.inPlan ? "Uit transferplan" : "In transferplan"}</button>
        {c.uid != null && <Link className={button} href={`/vergelijk?a=${r.starterUid ?? ""}&b=${c.uid}&rol=${encodeURIComponent(r.key)}`}>Vergelijk</Link>}
        <button type="button" className={`${button} hover:!text-[var(--critical)]`} title="Verwijder" aria-label={`${c.name} verwijderen`} onClick={onRemove}>
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8.5h6.8l.6-8.5M6.7 7v3.5M9.3 7v3.5" /></svg>
        </button>
      </div>
        {r.missing && <p className="mt-1.5 text-xs text-[var(--critical)]">{r.missing} staat niet bij zijn posities. Tot hij die leert, valt hij lager uit.</p>}
      </div>

      <Fold title="Alle rollen in je tactiek" brief={c.every.length ? `beste: ${c.every[0].label} ${nl(c.every[0].score, 1)}` : ""} {...fold("rollen")}>
        <EveryRole c={c} />
      </Fold>
      <Fold title={mine ? `Tegenover ${mine}` : "Tegenover de competitie"} brief={r.starter ? `nu ${signed(r.goals)} doelsaldo` : ""} tone={r.starter ? (r.goals >= 0 ? "var(--good)" : "var(--critical)") : undefined} {...fold("tegenover")}>
        <Radar compact axes={r.radar.him} other={r.radar.mine ?? undefined} names={mine ? [last(c.name), mine] : undefined} />
      </Fold>
      <Fold title="Waarom deze score" brief={top || "rond het gemiddelde"} {...fold("waarom")}>
        <Reasons reasons={r.reasons} max={5} />
        <p className="mt-2 text-xs text-[var(--text-muted)]">Doelsaldo per seizoen tegenover de gemiddelde basisspeler in je competitie.</p>
        {r.high - r.low >= 0.6 && <p className="mt-1 text-xs text-[var(--text-secondary)]">Je scouts weten het nog niet precies: tussen {nl(r.low, 1)} en {nl(r.high, 1)}.</p>}
        {r.coverage < 1 && <p className="mt-1 text-xs text-[var(--text-secondary)]">{Math.round(r.coverage * 100)}% van de weging is bekend.</p>}
      </Fold>
      <Fold title="Past dit in je budget" brief={verdict[0]!} tone={verdict[1]} {...fold("geld")}>
        <table className="tabular w-full text-xs">
          <thead><tr className="text-left text-[11px] text-[var(--text-muted)]"><th className="py-0.5 font-medium">Dan houd je over</th><th className="text-right font-medium">Transfers</th><th className="text-right font-medium">Salaris p/w</th></tr></thead>
          <tbody>
            <Left label="Nu" x={budget} />
            <Left label={`Met ${last(c.name)}`} x={after.alone} />
            {after.swap && <Left label={`En ${mine} ${starter!.onLoan ? "terug" : "verkocht"}`} x={after.swap} />}
          </tbody>
        </table>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">Schatting: bovenkant van de prijs en zijn huidige salaris (vaak vraagt hij meer){after.swap && !starter!.onLoan ? `, ${mine} voor zijn waarde in de save` : ""}. Je andere plannen tellen hier niet mee.</p>
      </Fold>
      <Fold title="Rapport en notitie" brief={c.note || (c.caStars != null ? `${nl(c.caStars, 1)} ★ nu, ${c.paStars != null ? nl(c.paStars, 1) : "?"} ★ potentie` : "sterren onbekend")} {...fold("rapport")}>
        <div className="flex gap-3 text-xs">
          <Stars label="Nu" value={c.caStars} onChange={(v) => updateScouted(c.id, { ca_stars: v })} />
          <Stars label="Potentie" value={c.paStars} onChange={(v) => updateScouted(c.id, { pa_stars: v })} />
        </div>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {c.facts.map(([k, v]) => <Fragment key={k}><dt className="text-[var(--text-muted)]">{k}</dt><dd>{v}</dd></Fragment>)}
        </dl>
        {c.scoutNote && <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{c.scoutNote}</p>}
        <textarea
          defaultValue={c.note} placeholder="Eigen notitie" aria-label={`Notitie bij ${c.name}`} rows={2}
          onBlur={(e) => { if (e.target.value !== c.note) { const note = e.target.value; start(() => updateScouted(c.id, { note })); } }}
          className="field mt-2 w-full px-2 py-1 text-xs"
        />
        {c.uid != null && <Link href={`/speler/${c.uid}`} className="text-xs text-[var(--accent)] hover:underline">Eerdere rapporten</Link>}
      </Fold>
    </section>
  );
}

function Left({ label, x }: { label: string; x: After }) {
  const cell = (v: number | null) => <td className="py-0.5 text-right font-medium" style={{ color: v == null ? undefined : v < 0 ? "var(--critical)" : v > 0 ? "var(--good)" : undefined }}>{v == null ? "?" : `${v < 0 ? "−" : ""}${money(Math.abs(v))}`}</td>;
  return <tr><td className="max-w-0 truncate py-0.5 pr-2" style={{ width: "45%" }}>{label}</td>{cell(x.budget)}{cell(x.room)}</tr>;
}

export function Stars({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void | Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-1">
      <span className="text-[var(--text-muted)]">{label}</span>
      <select value={value ?? ""} disabled={pending} onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); start(async () => { await onChange(v); }); }}
        className="field px-1 py-0.5">
        <option value="">?</option>
        {Array.from({ length: 11 }, (_, i) => i / 2).map((v) => <option key={v} value={v}>{nl(v, v % 1 ? 1 : 0)} ★</option>)}
      </select>
    </label>
  );
}
