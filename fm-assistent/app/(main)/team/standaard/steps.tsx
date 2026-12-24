"use client";

import { useOptimistic, useTransition } from "react";
import { setSetPieceStep } from "../../actions";
import type { Step } from "@/lib/set-pieces";

export type StepItem = { id: Step; title: string; body: React.ReactNode };

/** Stappenplan om af te vinken; de vinkjes blijven bij je save staan. */
export function Steps({ items, done }: { items: StepItem[]; done: string[] }) {
  const [, start] = useTransition();
  const [ticked, tick] = useOptimistic(done, (now, { id, on }: { id: string; on: boolean }) => (on ? [...now, id] : now.filter((x) => x !== id)));
  return (
    <ol className="flex flex-col gap-1.5">
      {items.map((s, i) => {
        const on = ticked.includes(s.id);
        return (
          <li key={s.id} className="tile flex items-start gap-3 px-3 py-2">
            <input
              id={`stap-${s.id}`} type="checkbox" checked={on} className="mt-0.5 size-4 shrink-0 accent-[var(--accent-fill)]"
              onChange={(e) => { const next = e.target.checked; start(async () => { tick({ id: s.id, on: next }); await setSetPieceStep(s.id, next); }); }}
            />
            <div className="min-w-0">
              <label htmlFor={`stap-${s.id}`} className={`cursor-pointer text-sm font-medium ${on ? "text-[var(--text-muted)] line-through" : ""}`}>{i + 1}. {s.title}</label>
              <div className="text-xs text-[var(--text-secondary)]">{s.body}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
