import { requireOwner } from "@/lib/auth";
import { activeSave, listSaves } from "@/lib/fm";
import { shortDate } from "@/lib/format";
import { logout } from "../actions";
import { localMode } from "@/lib/local";
import { Nav } from "./nav";
import { SaveSelect } from "./controls";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  const [saves, save] = await Promise.all([listSaves(), activeSave()]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">{save ? save.managed_club_name : "FM Assistent"}</h1>
          {save && (
            <p className="text-xs text-[var(--text-muted)]">
              In-game {shortDate(save.in_game_date)} · gesynct{" "}
              {save.synced_at ? new Date(save.synced_at).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" }) : "nooit"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Nav />
          {save && <SaveSelect saves={saves.map((s) => ({ id: s.id, name: s.name }))} current={save.id} />}
          {!localMode() && (
            <form action={logout}>
              <button className="px-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Uitloggen</button>
            </form>
            )}
        </div>
      </header>
      {save ? children : (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 text-sm text-[var(--text-secondary)]">
          Nog geen save gesynct. Start het sync-programma op je pc: <code>uv run fm_sync.py watch</code> in de map <code>fm-assistent/sync</code>.
        </div>
      )}
    </main>
  );
}
