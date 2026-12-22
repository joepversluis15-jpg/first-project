"use client";

import { useTransition } from "react";
import { setPlan } from "../actions";
import { button } from "../ui";

type Plan = { out: number[]; in: string[] };

export function MoveButton({ plan, label }: { plan: Plan; label: string }) {
  const [pending, start] = useTransition();
  return <button type="button" className={button} disabled={pending} onClick={() => start(() => setPlan(plan.out, plan.in))}>{label}</button>;
}

export function AddSelect({ kind, plan, label, groups }: {
  kind: "in" | "out"; plan: Plan; label: string; groups: { label: string; options: { value: string; label: string }[] }[];
}) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={label} value="" disabled={pending}
      onChange={(e) => { const v = e.target.value; if (v) start(() => (kind === "out" ? setPlan([...plan.out, Number(v)], plan.in) : setPlan(plan.out, [...plan.in, v]))); }}
      className="mt-2 w-full rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1.5 text-sm"
    >
      <option value="">{label}…</option>
      {groups.map((g) => g.options.length > 0 && (
        <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
      ))}
    </select>
  );
}
