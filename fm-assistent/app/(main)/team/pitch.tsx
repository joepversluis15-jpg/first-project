import Link from "next/link";
import { pctOn, type Player, type SlotComparison } from "@/lib/fm";
import type { XiSlot } from "@/lib/scoring";
import { nl } from "@/lib/format";
import type { Growth } from "@/lib/potential";
import { GrowthBar, pctColor } from "../ui";

export type Phase = "met" | "zonder";
/** Andere inhoud voor een vakje dan naam en score. */
export type Tile = { name: string; big: string; tone: string; foot?: string };

const lineOf = (code: string) =>
  code === "GK" ? 0 : /^D[LRC]$/.test(code) ? 1 : /^WB/.test(code) ? 2 : code === "DM" ? 2 : /^M/.test(code) ? 3 : /^AM/.test(code) ? 4 : 5;

/** Kolom 1-5: flanken buiten, centrale plekken verdeeld over het midden. */
function column(code: string, side: string): number {
  if (/^(D|WB|M|AM)[LR]$/.test(code)) return code.endsWith("L") ? 1 : 5;
  return side === "L" ? 2 : side === "R" ? 4 : 3;
}

/** De elf op het veld. Rand: groen of rood tegenover de competitie. Streep eronder: hier staat iemand beters op de bank. */
export function Pitch({ comparisons, xi, phase, selected, better, tiles, growth, href }: {
  comparisons: SlotComparison[]; xi: XiSlot<Player>[]; phase: Phase; selected: number | null;
  /** plek -> naam van de betere keuze */
  better: Map<number, string>;
  tiles?: Map<number, Tile>;
  /** speler -> hoe ver hij nog kan groeien, als schuiflijn onder zijn score */
  growth?: Map<number, Growth>;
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
      className="pitch grid gap-x-2.5 gap-y-2.5 p-3"
      style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}
    >
      <Lines />
      {spots.map(({ c, x, line, col, code }) => {
        const pct = pctOn(c, x.score);
        const on = selected === c.plek.n;
        const swap = better.get(c.plek.n);
        const tile = tiles?.get(c.plek.n);
        const g = x.player && growth?.get(x.player.uid);
        const color = tile?.tone ?? pctColor(pct);
        return (
          <Link
            key={c.plek.n}
            href={href(c.plek.n)}
            scroll={false}
            aria-current={on ? "true" : undefined}
            className={"spot relative min-w-0 px-2 py-1.5 text-center"}
            style={{ gridColumn: col, gridRow: lines.indexOf(line) + 1, "--tone": color } as React.CSSProperties}
          >
            <span className="block truncate text-[11px] font-medium text-[var(--text-secondary)]" title={(phase === "met" ? c.plek.role : c.plek.oopRole) ?? code}>
              {phase === "met" ? c.plek.code : code}
            </span>
            <span className={`block display truncate text-[14px] font-semibold leading-tight ${x.player ? "" : "text-[var(--critical)]"}`}>{tile?.name ?? (x.player ? lastName(x.player.name) : "niemand")}</span>
            <span className="display tabular block text-[20px] font-semibold leading-none" style={{ color }}>{tile?.big ?? (x.score != null ? nl(x.score, 1) : "–")}</span>
            {tile?.foot && <span className="mt-0.5 block truncate text-[11px] text-[var(--text-secondary)]">{tile.foot}</span>}
            {g && (
              <span className="mt-1 block">
                <GrowthBar g={g} />
                <span className="mt-0.5 flex justify-between gap-1 whitespace-nowrap text-[11px] leading-tight text-[var(--text-secondary)]">
                  <span>max <strong className="tabular font-semibold text-[var(--text-primary)]">{g.pa}</strong></span>
                  <span className="tabular" style={g.contract ? { color: "var(--series-4)", fontWeight: 600 } : g.state === "groeit" ? { color: "var(--good)" } : undefined}>{g.state === "vast" ? "vast" : g.tag}</span>
                </span>
              </span>
            )}
            {swap && <span className="mt-0.5 block truncate rounded bg-[var(--warn-bg)] px-1 text-[10px]">beter: {lastName(swap)}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** Veldlijnen, alleen decoratie. Jouw doel ligt onderaan. */
function Lines() {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)]"
      fill="none" stroke="rgb(255 255 255 / 0.85)" strokeWidth="1.5">
      <path vectorEffect="non-scaling-stroke" d="M0.5 0.5h99v99h-99z M0.5 50h99 M28 0.5v14h44v-14 M28 99.5v-14h44v14 M40 0.5v5h20v-5 M40 99.5v-5h20v5" />
      <ellipse vectorEffect="non-scaling-stroke" cx="50" cy="50" rx="10" ry="12" />
    </svg>
  );
}

/** "Eric da Silva Moreira" -> "da Silva Moreira"; een enkele naam blijft staan. */
export function lastName(name: string) {
  const parts = name.split(" ");
  return parts.length > 1 ? parts.slice(1).join(" ") : name;
}
