"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

// The login link lands here with the session in the URL fragment (#access_token=…).
// The fragment never reaches the server, so we store the session in cookies here.
export default function AuthCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Returns an error message, or null once the session is stored.
    async function login(): Promise<string | null> {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      // Remove the tokens from the address bar and browser history right away.
      window.history.replaceState(null, "", window.location.pathname);

      if (!access_token || !refresh_token) {
        return params.get("error_description") ?? "Deze link is ongeldig of al gebruikt.";
      }
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      return error ? error.message : null;
    }
    login().then((message) => {
      if (message) setError(message);
      else window.location.replace("/");
    });
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 text-sm">
        {error ? (
          <>
            <p className="mb-3 text-[var(--critical)]">Inloggen mislukt: {error}</p>
            <a href="/login" className="text-[var(--accent)] underline">
              Vraag een nieuwe link aan
            </a>
          </>
        ) : (
          <p className="text-[var(--text-secondary)]">Bezig met inloggen…</p>
        )}
      </div>
    </main>
  );
}
