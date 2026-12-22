import Link from "next/link";
import type { SlotComparison } from "@/lib/fm";
import { GROUP_LABEL, SLOT_LABEL, wingWarning, type Slot } from "@/lib/scoring";
import { nl } from "@/lib/format";
import { pctColor } from "../ui";

// Linie (van voren naar achteren) en kant per slot. Kant: 0 = links, 2 = midden, 4 = rechts.
const LINE: Record<Slot, number> = {
  ST: 0, AML: 1, AMC: 1, AMR: 1, ML: 2, MC: 2, MR: 2, MWBL: 2, MWBR: 2, DM: 3, WBL: 3, WBR: 3,
  DL: 4, DC: 4, DR: 4, GK: 5,
};
const SIDE: Partial<Record<Slot, number>> = {
  AML: 0, AMR: 4, ML: 0, MR: 4, MWBL: 0, MWBR: 4, WBL: 0, WBR: 4, DL: 0, DR: 4,
};
// Centrale plekken: verdeeld over de kolommen 1-3 (of breder bij meer dan drie).
const SPREAD: Record<number, number[]> = { 1: [2], 2: [1, 3], 3: [1, 2, 3], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4] };

type Placed = { s: SlotComparison; row: number; col: number };

function place(slots: SlotComparison[]): Placed[] {
  const lines = [...new Set(slots.map((s) => LINE[s.slot]))].sort((a, b) => a - b);
  const out: Placed[] = [];
  for (const [row, line] of lines.entries()) {
    const inLine = slots.filter((s) => LINE[s.slot] === line);
    const central = inLine.filter((s) => SIDE[s.slot] == null);
    const cols = SPREAD[central.length] ?? central.map((_, i) => i);
    central.forEach((s, i) => out.push({ s, row, col: cols[i] }));
    for (const s of inLine) if (SIDE[s.slot] != null) out.push({ s, row, col: SIDE[s.slot]! });
  }
  return out;
}

/**
 * De beste elf als veld: per plek de speler, zijn score en zijn percentiel in de competitie
 * (kleur). Eronder de beste vervanger. Zo zie je in één oogopslag waar het team zwak is.
 */
export function Pitch({ slots, alternatives }: { slots: SlotComparison[]; alternatives: Map<number, { name: string; score: number }[]> }) {
  const placed = place(slots);
  const rows = Math.max(...placed.map((p) => p.row)) + 1;
  return (
    <div
      className="grid gap-1.5 rounded-lg border border-[var(--pitch-line)] bg-[var(--pitch)] p-2"
      style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gridTemplateRows: `repeat(${rows}, auto)` }}
    >
      {placed.map(({ s, row, col }) => {
        const p = s.mine.player;
        const alt = alternatives.get(s.index)?.[0];
        const warn = p ? wingWarning(p.positions, s.slot) : null;
        const tip = [
          `${SLOT_LABEL[s.slot]} · ${GROUP_LABEL[s.group]}`,
          `Mediaan competitie ${nl(s.median, 1)} · top 25% ${nl(s.p75, 1)} · beste ${nl(s.best, 1)}`,
          ...(alternatives.get(s.index) ?? []).map((a) => `Alternatief: ${a.name} (${nl(a.score, 1)})`),
        ].join("\n");
        return (
          <div
            key={s.index}
            title={tip}
            className="min-w-0 rounded-md border-l-4 bg-[var(--surface-1)] px-2 py-1 shadow-sm"
            style={{ gridColumn: col + 1, gridRow: row + 1, borderLeftColor: pctColor(s.pct) }}
          >
            <div className="flex items-baseline justify-between gap-1 text-[10px] text-[var(--text-muted)]">
              <span className="font-medium">{SLOT_LABEL[s.slot]}</span>
              {s.pct != null && <span className="tabular font-semibold" style={{ color: pctColor(s.pct) }}>{s.pct}e</span>}
            </div>
            {p ? (
              <Link href={`/speler/${p.uid}`} className="block truncate text-xs font-medium hover:text-[var(--accent)] hover:underline">
                {p.name}
              </Link>
            ) : (
              <div className="truncate text-xs text-[var(--critical)]">niemand 15+</div>
            )}
            <div className="flex items-baseline justify-between gap-1">
              <span className="tabular text-sm font-semibold">{s.mine.score != null ? nl(s.mine.score, 1) : "–"}</span>
              {warn && <span className="text-[10px] text-[var(--critical)]" title="Met bal speelt dit slot op het middenveld: daar mist hij positiekennis">{warn}</span>}
            </div>
            <div className="truncate text-[10px] text-[var(--text-muted)]">
              {alt ? `alt: ${alt.name} ${nl(alt.score, 1)}` : "geen alternatief"}
            </div>
          </div>
        );
      })}
    </div>
  );
}
