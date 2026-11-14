"use client";

import { useState, useTransition } from "react";
import { syncNow } from "./actions";

export function SyncButton() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex items-center gap-3">
      {result && (
        <span className={`text-xs ${result.ok ? "text-[var(--text-secondary)]" : "text-[var(--critical)]"}`}>
          {result.ok ? "Bijgewerkt" : `Mislukt: ${result.message}`}
        </span>
      )}
      <button
        onClick={() => start(async () => setResult(await syncNow()))}
        disabled={pending}
        className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)] disabled:opacity-60"
      >
        {pending ? "Bezig…" : "Nu synchroniseren"}
      </button>
    </div>
  );
}
