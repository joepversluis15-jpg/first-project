import type { PhaseScore } from "@/lib/scouted";
import { nl, signed } from "@/lib/format";
import { posName } from "@/lib/tactic";
import { Score } from "../ui";
import { last, type CardData } from "./types";

/** Zijn score op elke rol van je tactiek, apart met en zonder bal. In het dossier (smal) zonder rolnamen en vergelijking. */
export function EveryRole({ c, wide }: { c: CardData; wide?: boolean }) {
  if (!c.every.length) return <p className="py-1 text-xs text-[var(--text-secondary)]">Te weinig attributen bekend. Maak een screenshot van zijn profiel.</p>;
  const top = c.every[0].score;
  const phase = (p: PhaseScore) => (
    <td>
      <span className="flex items-baseline gap-1.5">
        <span className={`shrink-0 text-xs ${p.natural ? "font-semibold" : "text-[var(--text-muted)]"}`}>{p.codes.split("/").map(posName).join("/")}{p.natural && <span className="text-[var(--accent)]" title="Staat bij zijn posities in het rapport"> ●</span>}</span>
        {wide && <span className="truncate text-xs text-[var(--text-muted)]" title={p.role ?? undefined}>{p.role}</span>}
        <span className="tabular ml-auto"><Score value={p.score} pct={p.pct} /></span>
      </span>
    </td>
  );
  return (
    <>
      <table className="dt table-fixed">
        <colgroup>{(wide ? ["7.5rem", undefined, undefined, "4.5rem", "10rem"] : ["4.6rem", undefined, undefined, "3.2rem"]).map((width, i) => <col key={i} style={{ width }} />)}</colgroup>
        <thead><tr><th>{wide ? "Rol in je tactiek" : "Rol"}</th><th>Met bal</th><th>Zonder bal</th><th className="num">Score</th>{wide && <th>Tegenover jouw speler</th>}</tr></thead>
        <tbody>
          {c.every.map((r) => (
            <tr key={r.key}>
              <td className={`truncate ${r.score === top ? "font-semibold" : ""}`} title={r.role ?? undefined}>{r.label}</td>
              {phase(r.ip)}
              {phase(r.oop)}
              <td className="num" title={r.high - r.low >= 0.1 ? `Tussen ${nl(r.low, 1)} en ${nl(r.high, 1)}: je scouts weten het nog niet precies` : undefined}><Score value={r.score} pct={r.pct} /></td>
              {wide && (
                <td className="text-xs"><span className="flex gap-1.5">
                  <span className="tabular w-8 text-right font-semibold" style={{ color: r.diff == null || Math.abs(r.diff) < 0.3 ? "var(--text-secondary)" : r.diff > 0 ? "var(--good)" : "var(--critical)" }}>{r.diff == null ? "gat" : signed(r.diff)}</span>
                  <span className="truncate text-[var(--text-secondary)]">{r.starter ? last(r.starter) : "niemand"}</span>
                </span></td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 whitespace-normal text-[11px] leading-snug text-[var(--text-muted)]">Puur op attributen, zonder aftrek voor een positie die hij niet kent: check die kennis in FM. ● staat in zijn rapport.{wide && " Score is het cijfer uit de lijst: een W telt als back, een DM die centraal verdedigt als mix van allebei, de rest op zijn rol met bal."}</p>
    </>
  );
}
