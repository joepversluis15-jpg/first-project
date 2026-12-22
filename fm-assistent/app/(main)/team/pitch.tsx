import Link from "next/link";
import { pctOn, type Player, type SlotComparison } from "@/lib/fm";
import type { XiSlot } from "@/lib/scoring";
import { nl } from "@/lib/format";
import { pctColor } from "../ui";

export type Phase = "met" | "zonder";

const lineOf = (code: string) =>
  code === "GK" ? 0 : /^D[LRC]$/.test(code) ? 1 : /^WB/.test(code) ? 2 : code === "DM" ? 2 : /^M/.test(code) ? 3 : /^AM/.test(code) ? 4 : 5;

/** Kolom 1-5: flanken buiten, centrale plekken verdeeld over het midden. */
function column(code: string, side: string): number {
  if (/^(D|WB|M|AM)[LR]$/.test(code)) return code.endsWith("L") ? 1 : 5;
  return side === "L" ? 2 : side === "R" ? 4 : 3;
}

/** De elf op het veld. Rand: groen of rood tegenover de competitie. Streep eronder: hier staat iemand beters op de bank. */
export function Pitch({ comparisons, xi, phase, selected, better, href }: {
  comparisons: SlotComparison[]; xi: XiSlot<Player>[]; phase: Phase; selected: number | null;
  /** plek -> naam van de betere keuze */
  better: Map<number, string>;
  href: (plek: number) => string;
}) {
  const spots = comparisons.map((c, i) => {
    const { plek } = c;
    const code = phase === "met" ? plek.ip : plek.oop;
    const side = phase === "met" ? plek.ipSide : plek.oopSide;
    return { c, x: xi[i], line: lineOf(code), col: column(code, side), code };
  });
  const lines = [...new Set(spots.map((s) => s.line))].sort((a, b) => b - a);
  return (
    <div
      className="grid gap-x-1.5 gap-y-3 rounded-lg border border-[var(--pitch-line)] bg-[var(--pitch)] p-3"
      style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}
    >
      {spots.map(({ c, x, line, col, code }) => {
        const pct = pctOn(c, x.score);
        const on = selected === c.plek.n;
        const swap = better.get(c.plek.n);
        return (
          <Link
            key={c.plek.n}
            href={href(c.plek.n)}
            scroll={false}
            aria-current={on ? "true" : undefined}
            className={`min-w-0 rounded-md border-t-4 bg-[var(--surface-1)] px-2 py-1.5 text-center shadow-sm hover:bg-[var(--surface-2)] ${on ? "outline-2 outline-[var(--accent)]" : ""}`}
            style={{ gridColumn: col, gridRow: lines.indexOf(line) + 1, borderTopColor: pctColor(pct) }}
          >
            <span className="block truncate text-[11px] font-medium text-[var(--text-secondary)]" title={(phase === "met" ? c.plek.role : c.plek.oopRole) ?? code}>
              {phase === "met" ? c.plek.code : code}
            </span>
            <span className={`block truncate text-xs font-semibold ${x.player ? "" : "text-[var(--critical)]"}`}>{x.player ? lastName(x.player.name) : "niemand"}</span>
            <span className="tabular block text-base font-semibold leading-tight" style={{ color: pctColor(pct) }}>{x.score != null ? nl(x.score, 1) : "–"}</span>
            {swap && <span className="mt-0.5 block truncate rounded bg-[var(--warn-bg)] px-1 text-[10px]">beter: {lastName(swap)}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** "Eric da Silva Moreira" -> "da Silva Moreira"; een enkele naam blijft staan. */
function lastName(name: string) {
  const parts = name.split(" ");
  return parts.length > 1 ? parts.slice(1).join(" ") : name;
}
