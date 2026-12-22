import Link from "next/link";
import { activeSave, analyze, loadClubs } from "@/lib/fm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  ATTR_LABEL, GROUP_LABEL, SLOT_GROUP, SLOT_LABEL, WEIGHTS, codesFitSlot, impactWeight, rangeScore,
  type Group, type Slot,
} from "@/lib/scoring";
import { money, nl, shortDate, signed } from "@/lib/format";
import { Card } from "../ui";
import { DataTable, type Column, type Row } from "../data-table";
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

const AGES = [21, 24, 28];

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

  const visible = enriched.filter((e) => !plek || outside || e.view?.fit !== "nee");

  const href = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const cur: Record<string, string | null> = { plek, buiten: outside ? "1" : null, ...patch };
    for (const [k, v] of Object.entries(cur)) if (v) q.set(k, v);
    const s = q.toString();
    return `/scouting${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-md px-2 py-0.5 text-xs ${active ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`;

  const columns: Column[] = [
    { key: "name", label: "Speler" },
    { key: "age", label: "Lft", num: true, asc: true },
    { key: "pos", label: "Posities" },
    { key: "stars", label: "Sterren", num: true, title: "Huidig / potentie volgens je scout" },
    { key: "rec", label: "Beoord." },
    { key: "know", label: "Kennis", num: true },
    { key: "score", label: plek ? `Score ${SLOT_LABEL[plek]}` : "Beste plek", num: true },
    { key: "gain", label: "Winst", num: true, title: "Doelsaldo per seizoen tegenover je zwakste basisspeler op die plek" },
    { key: "come", label: "Wil komen", title: `Reputatie speler en huidige club ≤ die van ${save.managed_club_name} (${ourRep})` },
    { key: "value", label: "Waarde / vraagprijs" },
    { key: "contract", label: "Contract" },
    { key: "date", label: "Gescout", asc: false },
    { key: "del", label: "", sortable: false },
  ];

  const tableRows: Row[] = visible.map(({ s, si, codes, ratings, view, wouldCome, age }) => ({
    id: s.id,
    search: `${s.name} ${si?.club_name ?? s.club_name ?? ""} ${codes.join(" ")}`,
    tags: [
      ...AGES.filter((a) => age != null && age <= a).map((a) => `u${a}`),
      ...(wouldCome ? ["wil"] : []),
    ],
    cells: {
      name: {
        v: s.name,
        n: (
          <details className="max-w-[28rem]">
            <summary className="cursor-pointer">
              <span className="font-medium">{s.name}</span>
              <span className="ml-1 text-xs text-[var(--text-muted)]">{si?.club_name ?? s.club_name}</span>
              {s.player_uid != null && (
                <Link href={`/speler/${s.player_uid}`} className="ml-2 text-xs text-[var(--accent)] hover:underline">verloop</Link>
              )}
            </summary>
            <Details s={s} ratings={ratings} starter={starter} highlight={view?.slot ?? null} />
          </details>
        ),
      },
      age,
      pos: { v: s.position ?? codes.join(", "), n: <span className="text-xs text-[var(--text-secondary)]">{s.position ?? codes.join(", ")}</span> },
      stars: {
        v: s.pa_stars ?? s.ca_stars,
        n: <span className="text-xs">{s.ca_stars != null ? nl(s.ca_stars, 1) : "–"} / {s.pa_stars != null ? nl(s.pa_stars, 1) : "–"} ★</span>,
      },
      rec: { v: s.recommendation, n: <span className="font-medium">{s.recommendation ?? "–"}</span> },
      know: { v: s.knowledge, n: s.knowledge != null ? `${s.knowledge}%` : "–" },
      score: { v: view?.mid ?? null, n: <RatingCell r={view} showSlot={!plek} /> },
      gain: {
        v: view?.gain ?? null,
        n: view?.gain == null ? "–" : (
          <span style={{ color: view.gain > 0 ? "var(--good)" : "var(--text-muted)" }} title={starter.get(view.slot) ? `tegenover ${starter.get(view.slot)!.name}` : undefined}>
            {signed(view.gain)}
          </span>
        ),
      },
      come: {
        v: wouldCome == null ? null : wouldCome ? "ja" : "lastig",
        n: wouldCome == null ? <span className="text-xs text-[var(--text-muted)]">onbekend</span> : wouldCome ? <span className="text-[var(--good)]">ja</span> : <span className="text-[var(--critical)]">lastig</span>,
      },
      value: {
        v: si?.transfer_value ?? null,
        n: <span className="text-xs">{s.value_text ?? money(si?.transfer_value)}{s.asking_text && <span className="ml-1 text-[var(--text-muted)]">vraagt {s.asking_text}</span>}</span>,
      },
      contract: { v: si?.contract_end ?? s.contract_text, n: <span className="text-xs">{s.contract_text ?? shortDate(si?.contract_end)}</span> },
      date: { v: s.updated_at, n: <span className="text-xs text-[var(--text-muted)]">{new Date(s.updated_at).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</span> },
      del: {
        v: null,
        n: (
          <form action={deleteScouted.bind(null, s.id)}>
            <button className="text-xs text-[var(--text-muted)] hover:text-[var(--critical)]" title="Verwijderen">✕</button>
          </form>
        ),
      },
    },
  }));

  return (
    <div className="flex flex-col gap-3">
      <Upload />

      <Card
        title={`Gescoute spelers (${visible.length}${visible.length !== scouted.length ? ` van ${scouted.length}` : ""})`}
        sub={`Gerekend op de plekken in je tactiek (${analysis?.formation ?? "?"}). Winst = doelsaldo per seizoen tegenover je zwakste basisspeler op die plek, op basis van wat je scout ziet. Klik op een naam voor zijn score op elke plek, op een kolomkop om te sorteren.`}
      >
        <div className="mb-2 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-[var(--text-muted)]">Plek</span>
          <Link href={href({ plek: null, buiten: null })} className={chip(!plek)}>Beste plek</Link>
          {slots.map((sl) => (
            <Link key={sl} href={href({ plek: sl })} className={chip(plek === sl)} title={starter.get(sl) ? `Nu: ${starter.get(sl)!.name} (${nl(starter.get(sl)!.score, 1)})` : undefined}>
              {SLOT_LABEL[sl]}
            </Link>
          ))}
          {plek && (
            <Link href={href({ buiten: outside ? null : "1" })} className={`${chip(outside)} ml-2`}>Ook spelers buiten deze positie</Link>
          )}
        </div>
        {plek && starter.get(plek) && (
          <p className="mb-2 text-xs text-[var(--text-secondary)]">
            Op {SLOT_LABEL[plek]} speelt nu {starter.get(plek)!.name} met {nl(starter.get(plek)!.score, 1)}. Elk punt hoger is ongeveer {nl(impactWeight(SLOT_GROUP[plek]), 1)} doelsaldo per seizoen.
          </p>
        )}

        {scouted.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Nog geen scoutingrapporten. Plak hierboven een screenshot uit FM.</p>
        ) : (
          <DataTable
            columns={columns}
            rows={tableRows}
            initialSort={{ key: "gain", dir: -1 }}
            searchable
            maxHeight="calc(100vh - 110px)"
            empty="Geen spelers met deze filters."
            filters={[
              { label: "Leeftijd", options: [{ value: "", label: "Elke" }, ...AGES.map((a) => ({ value: `u${a}`, label: `≤ ${a}` }))] },
              { options: [{ value: "", label: "Iedereen" }, { value: "wil", label: "Wil komen", title: `Reputatie speler en huidige club ≤ die van ${save.managed_club_name} (${ourRep})` }] },
            ]}
          />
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
