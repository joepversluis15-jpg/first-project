"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { posName } from "@/lib/tactic";
import { Swap, button } from "../ui";
import { starRows, type StarRow } from "@/lib/stars";
import { readTable, type Table } from "@/lib/table";
import { Stars } from "./dossier";
import { findPlayer, readScreenshot, saveReviewed, type Review, type Saved } from "./actions";

type Item = { id: number; state: "bezig" | "controle" | "fout"; message?: string; players: Review[]; preview: string };
export type Key = { key: string; label: string };

/**
 * Telt de sterren en leest de attributen van een lijst op het originele beeld. Verkleint een profiel daarna tot max. 2000 px
 * breed als JPEG en knipt een lijst in stukken, zodat het snel en
 * binnen de limiet gaat. Die volgorde moet zo: na verkleinen zijn halve sterren en kleine cijfers niet meer te zien.
 */
async function prepare(file: Blob): Promise<{ images: Blob[]; stars: StarRow[]; table: Table | null; heads: Blob | null }> {
  const bmp = await createImageBitmap(file);
  const full = new OffscreenCanvas(bmp.width, bmp.height).getContext("2d", { willReadFrequently: true })!;
  full.drawImage(bmp, 0, 0);
  const pixels = full.getImageData(0, 0, bmp.width, bmp.height);
  const stars = starRows(pixels);
  const table = readTable(pixels);
  if (table) return { images: await listParts(bmp, table), stars, table, heads: await headings(bmp, table) };
  const scale = Math.min(1, 2000 / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return { images: [await jpeg(canvas)], stars, table, heads: null };
}

const jpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Dit screenshot is niet te lezen."))), "image/jpeg", 0.9));

/** Waar de kopregel staat, in pixels: de strook boven de eerste rij. */
function headerArea(bmp: ImageBitmap, rows: Table["rows"]) {
  const first = rows[0].y * bmp.height, gap = rows.length > 1 ? (rows[1].y - rows[0].y) * bmp.height : 28;
  const top = Math.max(0, Math.round(first - gap * 1.7));
  return { top, h: Math.max(4, Math.round(first - gap * 0.4) - top), gap };
}

/**
 * Elke kolomkop apart uitgeknipt, genummerd onder elkaar. Naast elkaar sloeg de AI er soms één over, en dan stond elk
 * attribuut daarna één kolom verkeerd. FM lijnt een kop links uit, net voor het getal eronder.
 */
async function headings(bmp: ImageBitmap, { columns, rows }: Table): Promise<Blob> {
  const { top, h, gap } = headerArea(bmp, rows), line = Math.round(h * 2.5);
  const starts = columns.map((x) => Math.round(x * bmp.width - gap * 0.58));
  const steps = starts.slice(1).map((x, i) => x - starts[i]).sort((a, b) => a - b), usual = steps[Math.floor(steps.length / 2)]; // voor de laatste kolom
  const canvas = document.createElement("canvas");
  canvas.width = 460;
  canvas.height = line * columns.length;
  const g = canvas.getContext("2d")!;
  g.textBaseline = "middle";
  g.font = "bold 28px sans-serif";
  starts.forEach((x, i) => {
    const w = Math.min(130, starts[i + 1] ? starts[i + 1] - x : usual);
    g.fillStyle = "#ff0";
    g.fillText(`${i + 1}:`, 10, (i + 0.5) * line);
    g.drawImage(bmp, x, top, w, h, 80, i * line, w * 2.5, line);
  });
  return jpeg(canvas);
}

/**
 * Een lijst in stukken van hooguit 15 rijen, elk met de kopregel erboven en aan beide kanten het rijnummer. Zonder die
 * nummers schoof de AI clubs en bedragen op zodra er ergens een leeg vak was. Meer stukken
 * kan niet: het gratis tegoed laat maar 5 vragen per minuut toe.
 */
async function listParts(bmp: ImageBitmap, { rows }: Table): Promise<Blob[]> {
  const { top, h, gap } = headerArea(bmp, rows);
  const n = Math.ceil(rows.length / 15), size = Math.ceil(rows.length / n), side = 60;
  const scale = Math.min(2, 3600 / bmp.width); // uitvergroot: anders leest de AI kleine letters verkeerd
  return Promise.all(Array.from({ length: n }, (_, k) => {
    const mine = rows.slice(k * size, (k + 1) * size);
    const from = mine[0].y * bmp.height - gap / 2, height = mine[mine.length - 1].y * bmp.height + gap / 2 - from;
    const canvas = document.createElement("canvas"), body = h * scale;
    canvas.width = Math.round(bmp.width * scale) + 2 * side;
    canvas.height = Math.round(body + height * scale);
    const g = canvas.getContext("2d")!;
    g.drawImage(bmp, 0, top, bmp.width, h, side, 0, bmp.width * scale, h * scale);
    g.drawImage(bmp, 0, from, bmp.width, height, side, body, bmp.width * scale, height * scale);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 30px sans-serif";
    g.fillStyle = "#ff0";
    mine.forEach((r, i) => [side / 2, canvas.width - side / 2].forEach((x) => g.fillText(String(k * size + i + 1), x, body + (r.y * bmp.height - from) * scale)));
    return jpeg(canvas);
  }));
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
          const { images, stars, table, heads } = await prepare(f);
          for (const image of images) fd.append("image", image, "screenshot.jpg");
          fd.set("stars", JSON.stringify(stars));
          if (table && heads) {
            fd.set("table", JSON.stringify(table));
            fd.set("heads", heads, "koppen.jpg");
          }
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
            {it.state === "bezig" ? <span role="status">Screenshot wordt uitgelezen… Bij veel spelers tegelijk kan dit een minuut duren.</span> : (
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
  // Elke rij houdt zijn eigen nummer, ook als je er een weghaalt. Met de plek in de lijst als sleutel bleven de ingevulde namen
  // en attributen staan terwijl de spelers opschoven.
  const [rows, setRows] = useState(() => item.players.map((p, id) => ({ id, p })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (id: number, change: Partial<Review>) => setRows((xs) => xs.map((x) => (x.id === id ? { id, p: { ...x.p, ...change } } : x)));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await saveReviewed(rows.map(({ p: { match, ...p } }) => ({ ...p, match_uid: match?.uid ?? null })));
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
          <button type="button" onClick={save} disabled={busy || !rows.length} className="btn-primary">
            {busy ? "Opslaan…" : rows.length === 1 ? "Speler opslaan" : `${rows.length} spelers opslaan`}
          </button>
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--critical)]">{error}</p>}
      <ul className="mt-2 flex flex-col divide-y divide-[var(--border)]">
        {rows.map(({ id, p }) => <ReviewRow key={id} p={p} keys={keys} single={rows.length === 1} onChange={(c) => edit(id, c)} onRemove={() => setRows((xs) => xs.filter((x) => x.id !== id))} />)}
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
          {p.positions.length > 0 && ` · ${p.positions.map(posName).join(", ")}`}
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
