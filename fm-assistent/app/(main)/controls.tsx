"use client";

import { useTransition } from "react";
import { chooseSave, setSetting } from "./actions";

const select =
  "rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1.5 text-sm text-[var(--text-primary)] disabled:opacity-60";

export function SaveSelect({ saves, current }: { saves: { id: string; name: string }[]; current: string }) {
  const [pending, start] = useTransition();
  if (saves.length < 2) return null;
  return (
    <select aria-label="Save" className={select} disabled={pending} defaultValue={current} onChange={(e) => start(() => chooseSave(e.target.value))}>
      {saves.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

export function SettingSelect({
  label, setting, value, options,
}: { label: string; setting: "formation" | "competition_id"; value: string; options: { value: string; label: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
      {label}
      <select className={select} disabled={pending} value={value} onChange={(e) => start(() => setSetting(setting, e.target.value))}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
