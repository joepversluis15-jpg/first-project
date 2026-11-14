"use client";

import { useActionState } from "react";
import { sendLoginLink, type LoginState } from "./actions";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendLoginLink, {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <p className="text-sm text-[var(--text-secondary)]">
        Check je mail. Als dit adres toegang heeft, staat er een inloglink klaar.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-[var(--text-secondary)]">
        E-mailadres
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-[var(--accent)] px-3 py-2 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Versturen…" : "Stuur inloglink"}
      </button>
      {linkError && (
        <p className="text-sm text-[var(--critical)]">De link was verlopen of ongeldig. Vraag een nieuwe aan.</p>
      )}
      {state.status === "error" && (
        <p className="text-sm text-[var(--critical)]">Versturen mislukt: {state.message}</p>
      )}
    </form>
  );
}
