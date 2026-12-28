"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Swap, button } from "../ui";
import { starRows, type StarRow } from "@/lib/stars";
import { Stars } from "./dossier";
import { findPlayer, readScreenshot, saveReviewed, type Review, type Saved } from "./actions";

type Item = { id: number; state: "bezig" | "controle" | "fout"; message?: string; players: Review[]; preview: string };
export type Key = { key: string; label: string };

/**
 * Telt de sterren op het originele beeld en verkleint het daarna tot max. 2000 px breed als JPEG, zodat het snel en
 * binnen de limiet gaat. Die volgorde moet zo: na verkleinen zijn halve sterren niet meer te zien.
 */
async function prepare(file: Blob): Promise<{ image: Blob; stars: StarRow[] }> {
  const bmp = await createImageBitmap(file);
  const full = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d", { willReadFrequently: true })!;
  full.drawImage(bmp, 0, 0);
  const stars = starRows(full.getImageData(0, 0, bmp.width, bmp.height));
  const scale = Math.min(1, 2000 / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const image = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.9));
  return { image, stars };
}

export function Upload({ keys, onSaved }: { keys: Key[]; onSaved: (saved: Saved[]) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const queue = useRef(Promise.resolve());
  const next = useRef(0);
  const patch = useCallback((id: number, change: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...change } : x))), []);

  const add = useCallback((files: Blob[]) => {
    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      const id = ++next.current;
      setItems((xs) => [...xs, { id, state: "bezig", players: [], preview: URL.createObjectURL(f) }]);
      // Eén voor één, zodat de AI-aanroepen elkaar niet in de weg zitten.
      queue.current = queue.current.then(async () => {
        try {
          const fd = new FormData();
          const { image, stars } = await prepare(f);
          fd.set("image", image, "screenshot.jpg");
          fd.set("stars", JSON.stringify(stars));
          const r = await readScreenshot(fd);
          if (!r.ok) patch(id, { state: "fout", message: r.message });
          else if (!r.players.length) patch(id, { state: "fout", message: "Geen speler gevonden op dit screenshot." });
          else patch(id, { state: "controle", players: r.players });
        } catch (e) {
          patch(id, { state: "fout", message: e instanceof Error ? e.message : "Uploaden mislukt" });
        }
      });
    }
  }, [patch]);

  const remove = (item: Item) => {
    URL.revokeObjectURL(item.preview);
    setItems((xs) => xs.filter((x) => x.id !== item.id));
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        add(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [add]);

  return (
    <div className="flex flex-col gap-2">
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add([...e.dataTransfer.files]); }}
        className={`flex cursor-pointer flex-wrap items-center justify-center gap-x-2 rounded-[14px] border border-dashed px-3 py-1.5 transition-colors hover:border-[var(--accent)] text-center text-xs focus-within:border-[var(--accent)] ${drag ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--track-line)] bg-white/50"}`}
      >
        <span className="font-medium">Plak een screenshot met Ctrl+V</span>
        <span className="text-[var(--text-secondary)]">of sleep of kies een bestand. Een spelersprofiel geeft de beste beoordeling.</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {items.map((it) => it.state === "controle"
        ? <ReviewPanel key={it.id} item={it} keys={keys} onDone={(saved) => { onSaved(saved); remove(it); }} onCancel={() => remove(it)} />
        : (
          <div key={it.id} className="flex items-center gap-3 card px-3 py-2 text-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- lokale voorvertoning, geen bestand op de server */}
            <img src={it.preview} alt="" className="h-9 w-16 rounded object-cover" />
            {it.state === "bezig" ? <span role="status">Screenshot wordt uitgelezen…</span> : (
              <><span className="text-[var(--critical)]">{it.message}</span><button type="button" className={`${button} ml-auto`} onClick={() => remove(it)}>Sluiten</button></>
            )}
          </div>
        ))}
    </div>
  );
}

const field = "field px-2 py-1 text-xs";
const show = (a?: { min: number; max: number }) => (!a ? "" : a.min === a.max ? String(a.min) : `${a.min}-${a.max}`);
/** "14" of "12-15"; null als het geen geldige waarde is. */
function parseRange(text: string): { min: number; max: number } | null {
  const m = text.trim().match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2] ?? m[1]);
  return a >= 1 && b >= 1 && a <= 20 && b <= 20 ? { min: Math.min(a, b), max: Math.max(a, b) } : null;
}

function ReviewPanel({ item, keys, onDone, onCancel }: { item: Item; keys: Key[]; onDone: (saved: Saved[]) => void; onCancel: () => void }) {
  const [players, setPlayers] = useState(item.players);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (i: number, change: Partial<Review>) => setPlayers((xs) => xs.map((x, j) => (j === i ? { ...x, ...change } : x)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await saveReviewed(players.map(({ match, ...p }) => ({ ...p, match_uid: match?.uid ?? null })));
      if (r.ok) onDone(r.saved);
      else setError(r.message);
    } catch {
      setError("Opslaan mislukt. Probeer het opnieuw.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card !border-[var(--accent)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">Klopt dit?</h2>
        <a href={item.preview} target="_blank" rel="noreferrer" className="text-xs text-[var(--accent)] hover:underline">Screenshot bekijken</a>
        <span className="ml-auto flex gap-2">
          <button type="button" className={button} onClick={onCancel} disabled={busy}>Weggooien</button>
          <button type="button" onClick={save} disabled={busy || !players.length} className="btn-primary">
            {busy ? "Opslaan…" : players.length === 1 ? "Speler opslaan" : `${players.length} spelers opslaan`}
          </button>
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--critical)]">{error}</p>}
      <ul className="mt-2 flex flex-col divide-y divide-[var(--border)]">
        {players.map((p, i) => <ReviewRow key={i} p={p} keys={keys} single={players.length === 1} onChange={(c) => edit(i, c)} onRemove={() => setPlayers((xs) => xs.filter((_, j) => j !== i))} />)}
      </ul>
    </section>
  );
}

function ReviewRow({ p, keys, single, onChange, onRemove }: { p: Review; keys: Key[]; single: boolean; onChange: (c: Partial<Review>) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(single);
  const [bad, setBad] = useState<string | null>(null);
  const gk = p.positions.includes("GK");
  const GK = ["agility", "reflexes", "aerial_reach", "handling", "concentration", "acceleration"];
  const mine = keys.filter((k) => (gk ? GK.includes(k.key) : !["agility", "reflexes", "aerial_reach", "handling"].includes(k.key)));
  const missing = mine.filter((k) => !p.attributes.some((a) => a.key === k.key));
  const doubts = [
    !p.match && "niet gevonden in je save, controleer de naam",
    !p.positions.length && !p.match && "positie onbekend",
    !p.match && (p.ca_stars == null || p.pa_stars == null) && "sterren niet volledig in beeld, vul ze zelf in of maak de kolommen Ability en Potential in FM breder",
    missing.length > 0 && `niet zichtbaar: ${missing.map((k) => k.label).join(", ")}`,
  ].filter(Boolean);

  const span = (label: string, r?: { min: number; max: number }) => r && r.max > r.min && `${label} ${String(r.min).replace(".", ",")} tot ${String(r.max).replace(".", ",")}`;
  const unsure = [span("nu", p.star_range?.ca), span("potentie", p.star_range?.pa)].filter(Boolean);

  const setAttr = (key: string, text: string) => {
    const others = p.attributes.filter((a) => a.key !== key);
    if (text.trim() === "") { setBad(null); return onChange({ attributes: others }); }
    const r = parseRange(text);
    if (!r) return setBad(key);
    setBad(null);
    onChange({ attributes: [...others, { key: key as Review["attributes"][number]["key"], ...r }] });
  };

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Naam" defaultValue={p.name} className={`${field} w-44 font-medium`}
          onBlur={async (e) => {
            const name = e.target.value.trim();
            if (!name || name === p.name) return;
            onChange({ name });
            onChange({ match: await findPlayer({ ...p, name }) });
          }} />
        <span className="text-xs text-[var(--text-secondary)]">
          {p.match ? <>{p.match.name}, {p.match.club_name ?? "zonder club"}{p.match.age ? `, ${p.match.age} jaar` : ""}</> : p.club ?? "club onbekend"}
          {p.positions.length > 0 && ` · ${p.positions.join(", ")}`}
        </span>
        <span className="ml-auto flex items-center gap-3 text-xs">
          <Stars label="Nu" value={p.ca_stars} onChange={(v) => onChange({ ca_stars: v })} />
          <Stars label="Potentie" value={p.pa_stars} onChange={(v) => onChange({ pa_stars: v })} />
          <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}>Attributen <Swap on={open} a="▾" b="▴" /></button>
          {!single && <button type="button" className="text-[var(--text-muted)] hover:text-[var(--critical)]" onClick={onRemove} aria-label={`${p.name} niet opslaan`}>✕</button>}
        </span>
      </div>
      {doubts.length > 0 && <p className="mt-1 text-xs text-[var(--text-secondary)]">Let op: {doubts.join("; ")}.</p>}
      {unsure.length > 0 && <p className="mt-1 text-xs text-[var(--text-secondary)]">Nog onzeker (witte sterren): {unsure.join(", ")}.</p>}
      {open && (
        <div className="mt-2 flex flex-wrap gap-2">
          {mine.map((k) => (
            <label key={k.key} className="flex w-24 flex-col text-[11px] text-[var(--text-muted)]">
              {k.label}
              <input defaultValue={show(p.attributes.find((a) => a.key === k.key))} placeholder="?" inputMode="numeric" aria-invalid={bad === k.key}
                onBlur={(e) => setAttr(k.key, e.target.value)} className={`${field} tabular text-[var(--text-primary)] ${bad === k.key ? "!border-[var(--critical)]" : ""}`} />
            </label>
          ))}
          {bad && <p className="w-full text-xs text-[var(--critical)]">Vul een getal van 1 tot 20 in, of een bereik zoals 12-15.</p>}
        </div>
      )}
    </li>
  );
}
