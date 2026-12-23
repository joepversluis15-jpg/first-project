"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { chooseSave, setRole, setSetting, stopApp, syncNow } from "./actions";
import { Swap } from "./ui";

export function SyncButton() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2 lg:flex-1">
      {result && !pending && (
        <span className={`text-xs ${result.ok ? "text-[var(--text-secondary)]" : "text-[var(--critical)]"}`}>
          {result.ok ? "Bijgewerkt" : `Mislukt: ${result.message}`}
        </span>
      )}
      <button
        onClick={() => start(async () => setResult(await syncNow()))}
        disabled={pending}
        title="Leest je save opnieuw in (duurt ongeveer anderhalve minuut)"
        className="btn-primary lg:w-full"
      >
        <Swap on={pending} a="↻ Sync" b="Bezig…" />
      </button>
    </div>
  );
}

export function StopButton() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <>
      {result && !result.ok && !pending && <span className="text-xs text-[var(--critical)]">Stoppen mislukt: {result.message}</span>}
      <button
        onClick={() => start(async () => setResult(await stopApp()))}
        disabled={pending}
        title="Zet de site en de sync uit"
        className="btn"
      >
        <Swap on={pending} a="■ Stop" b="Stopt…" />
      </button>
      {result?.ok && createPortal(
        <div role="alertdialog" aria-labelledby="gestopt" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-2 bg-[var(--page)] px-4 text-center">
          <h1 id="gestopt" className="text-lg font-semibold">FM Assistent is gestopt</h1>
          <p className="text-sm text-[var(--text-secondary)]">Je kunt dit tabblad sluiten. Weer starten doe je met de snelkoppeling op je bureaublad.</p>
        </div>,
        document.body,
      )}
    </>
  );
}

const select =
  "field px-1.5 py-1 text-xs text-[var(--text-primary)] disabled:opacity-60";

export function SaveSelect({ saves, current }: { saves: { id: string; name: string }[]; current: string }) {
  const [pending, start] = useTransition();
  if (saves.length < 2) return null;
  return (
    <select aria-label="Save" className={`${select} lg:w-full`} disabled={pending} defaultValue={current} onChange={(e) => start(() => chooseSave(e.target.value))}>
      {saves.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

export function SettingSelect({
  label, setting, value, options, stack,
}: { label: string; /** label boven het veld, voor de zijbalk */ stack?: boolean; setting: "tactic" | "focus" | "competition_id"; value: string; options: { value: string; label: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <label className={`flex gap-1 text-xs text-[var(--text-muted)] ${stack ? "items-center lg:flex-col lg:items-stretch" : "items-center"}`} title={label}>
      <span className={stack ? "" : "hidden 2xl:inline"}>{label}</span>
      <select aria-label={label} className={`${select} min-w-0`} disabled={pending} value={value} onChange={(e) => start(() => setSetting(setting, e.target.value))}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function RoleSelect({ tactic, n, value, options }: { tactic: string; n: number; value: string; options: string[] }) {
  const [pending, start] = useTransition();
  return (
    <select aria-label="Rol op deze plek" className={select} disabled={pending} value={value} onChange={(e) => start(() => setRole(tactic, n, e.target.value))}>
      <option value="">Rol uit de save</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
