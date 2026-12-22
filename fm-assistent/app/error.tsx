"use client"; // Error boundaries moeten client components zijn.

import { useEffect, useRef } from "react";

// Vangt fouten op in alle pagina's en in de (main)-layout, bijvoorbeeld geen verbinding met
// Supabase vlak na het opstarten van de pc. Eén keer vanzelf opnieuw proberen, daarna een knop.
export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const tried = useRef(false);
  const offline = /fetch failed|network|ENOTFOUND|ECONNRESET|ETIMEDOUT/i.test(error.message);

  useEffect(() => {
    if (offline && !tried.current) {
      tried.current = true;
      const t = setTimeout(() => retry(), 3000);
      return () => clearTimeout(t);
    }
  }, [offline, retry]);

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
        <h1 className="text-lg font-semibold">
          {offline ? "Geen verbinding met de database" : "Er ging iets mis"}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {offline
            ? "Supabase is even niet bereikbaar. Dat gebeurt soms vlak na het opstarten van je pc, als de internetverbinding nog niet klaar is. Ik probeer het zo vanzelf opnieuw."
            : "De pagina kon niet geladen worden. Probeer het opnieuw; helpt dat niet, start de app dan opnieuw met de snelkoppeling op je bureaublad."}
        </p>
        <p className="mt-2 text-xs text-[var(--text-muted)]">{error.message}</p>
        <button
          onClick={() => retry()}
          className="mt-4 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white"
        >
          Opnieuw proberen
        </button>
      </div>
    </main>
  );
}
