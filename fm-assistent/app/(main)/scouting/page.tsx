import Link from "next/link";
import { activeSave, analyze, loadClubs } from "@/lib/fm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  ATTR_LABEL, GROUP_LABEL, SLOT_GROUP, SLOT_LABEL, WEIGHTS, codesFitSlot, impactWeight, rangeScore,
  type Group, type Slot,
} from "@/lib/scoring";
import { money, nl, shortDate, signed } from "@/lib/format";
import { Card, Table, td, th } from "../ui";
import { Upload } from "./upload";
import { deleteScouted } from "./actions";

type ScoutedRow = {
  id: string; player_uid: number | null; name: string; club_name: string | null; age: number | null;
  position: string | null; ca_stars: number | null; pa_stars: number | null; recommendation: string | null;
  knowledge: number | null; attributes: Record<string, { min: number; max: number }>; value_text: string | null;
  asking_text: string | null; wage_text: string | null; contract_text: string | null; notes: string | null;
  updated_at: string; extra: { positions?: string[] };
};
type SaveInfo = { uid: number; club_uid: number | null; club_name: string | null; reputation_current: number | null; contract_end: string | null; transfer_value: number | null; age: number | null; natural_positions: string[] | null };

/** Score en winst van één speler op één plek in je tactiek. */
type SlotRating = {
  slot: Slot;
  group: Group;
  fit: "ja" | "nee" | "onbekend";
  low: number | null;
  mid: number | null;
  high: number | null;
  coverage: number;
  gain: number | null; // doelsaldo/seizoen t.o.v. je zwakste basisspeler op die plek
  warning: string | null; // bv. wingslot zonder M(R)
};

const SORTS = { winst: "Verwachte winst", pa: "Potentie (sterren)", kennis: "Kennis", recent: "Laatst gescout" } as const;
type Sort = keyof typeof SORTS;

export default async function ScoutingPage({ searchParams }: PageProps<"/scouting">) {
  const save = (await activeSave())!;
  const sp = await searchParams;

  const db = supabaseAdmin();
  const [{ data: rows, error }, analysis, clubs] = await Promise.all([
    db.from("fm_scouted").select("*").eq("save_id", save.id).order("updated_at", { ascending: false }),
    analyze(save),
    loadClubs(save),
  ]);
  if (error) throw new Error(error.message);
  const scouted = (rows ?? []) as ScoutedRow[];

  // De plekken in je tactiek, elk één keer (3 x DC wordt één DC).
  const slots = [...new Set(analysis?.slots ?? [])];
  const plek = typeof sp.plek === "string" && (slots as string[]).includes(sp.plek) ? (sp.plek as Slot) : null;
  const outside = sp.buiten === "1"; // ook spelers die die plek niet van nature spelen
  const maxAge = typeof sp.leeftijd === "string" && /^\d+$/.test(sp.leeftijd) ? Number(sp.leeftijd) : null;
  const willing = sp.wilkomen === "1";
  const sort: Sort = typeof sp.sort === "string" && sp.sort in SORTS ? (sp.sort as Sort) : "winst";

  // Niet-kwaliteitsinfo uit de save (club, reputatie, contract, waarde): nooit attributen.
  const uids = scouted.map((s) => s.player_uid).filter((u): u is number => u != null);
  const info = new Map<number, SaveInfo>();
  if (uids.length) {
    const { data } = await db.from("fm_players").select("uid,club_uid,club_name,reputation_current,contract_end,transfer_value,age,natural_positions").eq("sync_id", save.current_sync_id!).in("uid", uids);
    for (const r of (data ?? []) as SaveInfo[]) info.set(r.uid, r);
  }

  // Per plek de zwakste basisspeler in je beste elf: die zou een aankoop vervangen.
  const starter = new Map<Slot, { score: number; name: string }>();
  for (const x of analysis?.own.xi ?? []) {
    if (x.score == null) continue;
    const cur = starter.get(x.slot);
    if (!cur || x.score < cur.score) starter.set(x.slot, { score: x.score, name: x.player!.name });
  }
  const ourRep = save.managed_club_reputation ?? 0;

  const enriched = scouted.map((s) => {
    const si = s.player_uid != null ? info.get(s.player_uid) : undefined;
    const codes = s.extra?.positions?.length ? s.extra.positions : si?.natural_positions ?? [];
    const ratings: SlotRating[] = slots.map((slot) => {
      const group = SLOT_GROUP[slot];
      const r = rangeScore(s.attributes, group);
      const fit = codesFitSlot(codes, slot);
      const st = starter.get(slot);
      const side = slot === "MWBR" ? "MR" : slot === "MWBL" ? "ML" : null;
      return {
        slot, group, fit,
        low: r?.low ?? null, mid: r?.mid ?? null, high: r?.high ?? null, coverage: r?.coverage ?? 0,
        gain: r && st ? (r.mid - st.score) * impactWeight(group) : null,
        warning: side && fit === "ja" && !codes.map((c) => c.toUpperCase()).includes(side) ? `geen ${side}` : null,
      };
    });
    // Beste plek: hoogste winst op een plek die hij van nature speelt (of waarvan het onbekend is).
    const rank = (r: SlotRating) => r.gain ?? (r.mid != null ? r.mid - 100 : -999);
    const playable = ratings.filter((r) => r.fit !== "nee" && r.mid != null);
    const best = playable.sort((a, b) => rank(b) - rank(a))[0] ?? null;
    const clubRep = si?.club_uid != null ? clubs.get(si.club_uid)?.reputation ?? null : null;
    const wouldCome = si ? (si.reputation_current ?? 0) <= ourRep && (clubRep ?? 0) <= ourRep : null;
    return { s, si, codes, ratings, best, view: plek ? ratings.find((r) => r.slot === plek)! : best, wouldCome, age: s.age ?? si?.age ?? null };
  });

  const filtered = enriched
    .filter((e) => !plek || outside || e.view?.fit !== "nee")
    .filter((e) => maxAge == null || (e.age != null && e.age <= maxAge))
    .filter((e) => !willing || e.wouldCome === true)
    .sort((a, b) => {
      if (sort === "pa") return (b.s.pa_stars ?? 0) - (a.s.pa_stars ?? 0);
      if (sort === "kennis") return (b.s.knowledge ?? 0) - (a.s.knowledge ?? 0);
      if (sort === "recent") return b.s.updated_at.localeCompare(a.s.updated_at);
      return (b.view?.gain ?? -99) - (a.view?.gain ?? -99);
    });

  const href = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const cur: Record<string, string | null> = {
      plek, buiten: outside ? "1" : null, leeftijd: maxAge?.toString() ?? null, wilkomen: willing ? "1" : null,
      sort: sort === "winst" ? null : sort, ...patch,
    };
    for (const [k, v] of Object.entries(cur)) if (v) q.set(k, v);
    const s = q.toString();
    return `/scouting${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-md px-2.5 py-1 text-xs ${active ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;
  const sep = <span className="mx-1 text-[var(--border)]">|</span>;

  return (
    <div className="flex flex-col gap-4">
      <Card title="Scoutingrapport toevoegen" sub="Alleen wat je scouts zien telt: sterren, beoordeling, kennis en de attributen in beeld. Echte attributen uit de save worden hier nooit getoond.">
        <Upload />
      </Card>

      <Card
        title={`Gescoute spelers (${filtered.length}${filtered.length !== scouted.length ? ` van ${scouted.length}` : ""})`}
        sub={`Gerekend op de plekken in je tactiek (${analysis?.formation ?? "?"}). Winst = doelsaldo per seizoen tegenover je zwakste basisspeler op die plek, op basis van wat je scout ziet. Klik op een naam voor zijn score op elke plek.`}
      >
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-[var(--text-muted)]">Plek:</span>
          <Link href={href({ plek: null, buiten: null })} className={chip(!plek)}>Beste plek</Link>
          {slots.map((sl) => (
            <Link key={sl} href={href({ plek: sl })} className={chip(plek === sl)} title={starter.get(sl) ? `Nu: ${starter.get(sl)!.name} (${nl(starter.get(sl)!.score, 1)})` : undefined}>
              {SLOT_LABEL[sl]}
            </Link>
          ))}
          {plek && (
            <>
              {sep}
              <Link href={href({ buiten: outside ? null : "1" })} className={chip(outside)}>Ook spelers buiten deze positie</Link>
            </>
          )}
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {[null, "21", "24", "28"].map((a) => <Link key={a ?? "all"} href={href({ leeftijd: a })} className={chip(String(maxAge ?? "") === (a ?? ""))}>{a ? `≤ ${a} jaar` : "Elke leeftijd"}</Link>)}
          {sep}
          <Link href={href({ wilkomen: willing ? null : "1" })} className={chip(willing)} title={`Reputatie speler en huidige club ≤ die van ${save.managed_club_name} (${ourRep})`}>Wil komen</Link>
          {sep}
          {(Object.keys(SORTS) as Sort[]).map((k) => <Link key={k} href={href({ sort: k === "winst" ? null : k })} className={chip(sort === k)}>{SORTS[k]}</Link>)}
        </div>
        {plek && starter.get(plek) && (
          <p className="mb-3 text-xs text-[var(--text-secondary)]">
            Op {SLOT_LABEL[plek]} speelt nu {starter.get(plek)!.name} met {nl(starter.get(plek)!.score, 1)}. Elk punt hoger is ongeveer {nl(impactWeight(SLOT_GROUP[plek]), 1)} doelsaldo per seizoen.
          </p>
        )}

        {filtered.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{scouted.length ? "Geen spelers met deze filters." : "Nog geen scoutingrapporten. Plak hierboven een screenshot uit FM."}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Speler</th><th className={th}>Leeftijd</th><th className={th}>Posities</th><th className={th}>Sterren</th>
                <th className={th}>Beoord.</th><th className={th}>Kennis</th><th className={th}>{plek ? `Score ${SLOT_LABEL[plek]}` : "Beste plek"}</th><th className={th}>Winst</th>
                <th className={th}>Wil komen</th><th className={th}>Waarde / vraagprijs</th><th className={th}>Contract</th><th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ s, si, codes, ratings, view, wouldCome, age }) => (
                <tr key={s.id} className="align-top">
                  <td className={td}>
                    <details>
                      <summary className="cursor-pointer">
                        <span className="font-medium">{s.name}</span>
                        <span className="ml-1 text-xs text-[var(--text-muted)]">{si?.club_name ?? s.club_name}</span>
                        {s.player_uid != null && (
                          <Link href={`/speler/${s.player_uid}`} className="ml-2 text-xs text-[var(--accent)] hover:underline">verloop</Link>
                        )}
                      </summary>
                      <Details s={s} ratings={ratings} starter={starter} highlight={view?.slot ?? null} />
                    </details>
                  </td>
                  <td className={`${td} tabular`}>{age ?? "–"}</td>
                  <td className={`${td} text-xs text-[var(--text-secondary)]`}>{s.position ?? codes.join(", ")}</td>
                  <td className={`${td} tabular text-xs`}>{s.ca_stars != null ? nl(s.ca_stars, 1) : "–"} / {s.pa_stars != null ? nl(s.pa_stars, 1) : "–"} ★</td>
                  <td className={`${td} font-medium`}>{s.recommendation ?? "–"}</td>
                  <td className={`${td} tabular`}>{s.knowledge != null ? `${s.knowledge}%` : "–"}</td>
                  <td className={`${td} tabular`}><RatingCell r={view} showSlot={!plek} /></td>
                  <td className={`${td} tabular`} style={{ color: view?.gain == null ? undefined : view.gain > 0 ? "var(--good)" : "var(--text-muted)" }}>
                    {view?.gain == null ? "–" : signed(view.gain)}
                    {view?.gain != null && starter.get(view.slot) && <div className="text-[10px] text-[var(--text-muted)]">vs {starter.get(view.slot)!.name}</div>}
                  </td>
                  <td className={td}>{wouldCome == null ? <span className="text-xs text-[var(--text-muted)]">onbekend</span> : wouldCome ? <span className="text-[var(--good)]">ja</span> : <span className="text-[var(--critical)]">lastig</span>}</td>
                  <td className={`${td} text-xs`}>{s.value_text ?? money(si?.transfer_value)}{s.asking_text && <div className="text-[var(--text-muted)]">vraagt {s.asking_text}</div>}</td>
                  <td className={`${td} text-xs`}>{s.contract_text ?? shortDate(si?.contract_end)}</td>
                  <td className={td}>
                    <form action={deleteScouted.bind(null, s.id)}>
                      <button className="text-xs text-[var(--text-muted)] hover:text-[var(--critical)]" title="Verwijderen">✕</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

const spread = (r: SlotRating) => (r.low != null && r.high != null && r.high - r.low >= 0.3 ? ` ±${nl((r.high - r.low) / 2, 1)}` : "");

function RatingCell({ r, showSlot }: { r: SlotRating | null; showSlot: boolean }) {
  if (!r || r.mid == null) return <span className="text-xs text-[var(--text-muted)]">{r ? "te weinig bekend" : "geen plek in je tactiek"}</span>;
  return (
    <span title={`${GROUP_LABEL[r.group]}, ${Math.round(r.coverage * 100)}% van de testattributen bekend`}>
      {showSlot && <span className="mr-1 font-medium">{SLOT_LABEL[r.slot]}</span>}
      <span className={r.fit === "nee" ? "text-[var(--text-muted)]" : ""}>{nl(r.mid, 1)}</span>
      <span className="text-xs text-[var(--text-muted)]">{spread(r)}</span>
      {r.fit === "nee" && <span className="ml-1 text-[10px] text-[var(--text-muted)]">niet zijn positie</span>}
      {r.warning && <span className="ml-1 text-[10px] text-[var(--critical)]">{r.warning}</span>}
      {r.coverage < 0.9 && <span className="ml-1 text-[10px] text-[var(--series-4)]" title="Niet alle testattributen zijn bekend; scout hem verder voor een betrouwbare score">{Math.round(r.coverage * 100)}% bekend</span>}
    </span>
  );
}

function Details({ s, ratings, starter, highlight }: {
  s: ScoutedRow; ratings: SlotRating[]; starter: Map<Slot, { score: number; name: string }>; highlight: Slot | null;
}) {
  const show = (k: string) => {
    const v = s.attributes[k];
    return v ? (v.min === v.max ? `${v.min}` : `${v.min}-${v.max}`) : "?";
  };
  const group = ratings.find((r) => r.slot === highlight)?.group ?? null;
  const keys = group ? Object.keys(WEIGHTS[group]) : [];
  const other = Object.keys(s.attributes).filter((k) => !keys.includes(k)).sort();
  return (
    <div className="mt-2 max-w-lg whitespace-normal text-xs text-[var(--text-secondary)]">
      <table className="mb-2 w-full">
        <thead>
          <tr className="text-[var(--text-muted)]">
            <th className="py-0.5 pr-3 text-left font-normal">Plek</th><th className="py-0.5 pr-3 text-left font-normal">Score</th>
            <th className="py-0.5 pr-3 text-left font-normal">Nu daar</th><th className="py-0.5 text-left font-normal">Winst</th>
          </tr>
        </thead>
        <tbody>
          {ratings.map((r) => (
            <tr key={r.slot} className={`${r.slot === highlight ? "font-medium text-[var(--text-primary)]" : ""} ${r.fit === "nee" ? "opacity-50" : ""}`}>
              <td className="py-0.5 pr-3">{SLOT_LABEL[r.slot]}{r.fit === "nee" && " (niet zijn positie)"}{r.warning && <span className="ml-1 text-[var(--critical)]">{r.warning}</span>}</td>
              <td className="tabular py-0.5 pr-3">{r.mid != null ? `${nl(r.mid, 1)}${spread(r)}${r.coverage < 0.9 ? ` (${Math.round(r.coverage * 100)}% bekend)` : ""}` : "te weinig bekend"}</td>
              <td className="tabular py-0.5 pr-3">{starter.get(r.slot) ? `${starter.get(r.slot)!.name} ${nl(starter.get(r.slot)!.score, 1)}` : "–"}</td>
              <td className="tabular py-0.5" style={{ color: r.gain == null ? undefined : r.gain > 0 ? "var(--good)" : undefined }}>{r.gain == null ? "–" : signed(r.gain)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {keys.length > 0 && (
        <p className="mb-1">
          <span className="text-[var(--text-muted)]">Testattributen {highlight ? SLOT_LABEL[highlight] : ""}: </span>
          {keys.map((k) => `${ATTR_LABEL[k] ?? k} ${show(k)}`).join(" · ")}
        </p>
      )}
      {other.length > 0 && <p className="mb-1"><span className="text-[var(--text-muted)]">Overig: </span>{other.map((k) => `${k.replaceAll("_", " ")} ${show(k)}`).join(" · ")}</p>}
      {s.notes && <p className="mb-1">{s.notes}</p>}
      <p className="text-[var(--text-muted)]">Bijgewerkt {new Date(s.updated_at).toLocaleDateString("nl-NL")}{s.player_uid == null ? " · niet gekoppeld aan de save" : ""}</p>
    </div>
  );
}
