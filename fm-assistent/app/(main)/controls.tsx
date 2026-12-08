"use client";

import { useState, useTransition } from "react";
import { chooseSave, setSetting, syncNow } from "./actions";

export function SyncButton() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex items-center gap-2">
      {result && !pending && (
        <span className={`text-xs ${result.ok ? "text-[var(--text-secondary)]" : "text-[var(--critical)]"}`}>
          {result.ok ? "Bijgewerkt" : `Mislukt: ${result.message}`}
        </span>
      )}
      <button
        onClick={() => start(async () => setResult(await syncNow()))}
        disabled={pending}
        title="Leest je save opnieuw in (duurt ongeveer anderhalve minuut)"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)] disabled:opacity-60"
      >
        {pending ? "Bezig… (± 1,5 min)" : "Nu synchroniseren"}
      </button>
    </div>
  );
}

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
