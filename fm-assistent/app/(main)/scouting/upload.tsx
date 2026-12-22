"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadScreenshot, type UploadResult } from "./actions";

type Item = { id: number; label: string; state: "bezig" | "klaar" | "fout"; result?: UploadResult };

/** Verkleint een screenshot tot max. 2000 px breed als JPEG, zodat hij snel en binnen de limiet gaat. */
async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.9));
}

export function Upload() {
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const queue = useRef(Promise.resolve());
  const next = useRef(0);

  const add = useCallback((files: Blob[]) => {
    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      const id = ++next.current;
      setItems((xs) => [{ id, label: `Screenshot ${id}`, state: "bezig" }, ...xs]);
      // Eén voor één, zodat de AI-aanroepen elkaar niet in de weg zitten.
      queue.current = queue.current.then(async () => {
        try {
          const fd = new FormData();
          fd.set("image", await shrink(f), "screenshot.jpg");
          const result = await uploadScreenshot(fd);
          setItems((xs) => xs.map((x) => (x.id === id ? { ...x, state: result.ok ? "klaar" : "fout", result } : x)));
        } catch (e) {
          const message = e instanceof Error ? e.message : "Uploaden mislukt";
          setItems((xs) => xs.map((x) => (x.id === id ? { ...x, state: "fout", result: { ok: false, message } } : x)));
        }
      });
    }
  }, []);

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
    <div>
      <label
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add([...e.dataTransfer.files]); }}
        className={`flex cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-lg border-2 border-dashed px-3 py-2 text-center text-sm ${drag ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)]"}`}
      >
        <span className="font-medium">Scoutingrapport toevoegen: plak een screenshot (Ctrl+V, werkt overal op deze pagina), sleep of kies een bestand</span>
        <span className="text-xs text-[var(--text-muted)]">Rapport, profiel of shortlist uit FM, meerdere tegelijk mag. Alleen wat je scouts zien telt.</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {items.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap gap-x-2">
              <span className="text-[var(--text-muted)]">{it.label}:</span>
              {it.state === "bezig" && <span className="text-[var(--text-secondary)]">wordt uitgelezen…</span>}
              {it.state === "fout" && it.result && !it.result.ok && <span className="text-[var(--critical)]">{it.result.message}</span>}
              {it.state === "klaar" && it.result?.ok && (
                it.result.players.length === 0 ? <span className="text-[var(--text-secondary)]">geen speler gevonden</span> :
                <span>
                  {it.result.players.map((p, i) => (
                    <span key={i}>
                      {i > 0 && ", "}
                      {p.name} <span className="text-[var(--text-muted)]">({p.status}{p.matched ? "" : ", niet gekoppeld aan save"})</span>
                    </span>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
