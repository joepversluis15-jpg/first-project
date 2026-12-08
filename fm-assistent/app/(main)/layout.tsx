import { requireOwner } from "@/lib/auth";
import { activeSave, listSaves } from "@/lib/fm";
import { shortDate } from "@/lib/format";
import { logout } from "../actions";
import { localMode } from "@/lib/local";
import { unsyncedSaveTime } from "@/lib/sync-status";
import { Nav } from "./nav";
import { SaveSelect } from "./controls";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  const [saves, save] = await Promise.all([listSaves(), activeSave()]);
  const unsynced = save ? await unsyncedSaveTime(save.name, save.synced_at) : null;
  const when = (d: Date | string) =>
    new Date(d).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">{save ? save.managed_club_name : "FM Assistent"}</h1>
          {save && (
            <p className="text-xs text-[var(--text-muted)]">
              In-game {shortDate(save.in_game_date)} · gesynct{" "}
              {save.synced_at ? when(save.synced_at) : "nooit"}
            </p>
          )}
        </div>
        {unsynced && (
          <p className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            Je save van {when(unsynced)} staat nog niet in de database. Draait het venster{" "}
            <strong>FM Assistent sync</strong> niet meer? Dubbelklik dan <code>sync\start-sync.cmd</code>, of start{" "}
            <code>start-fm.cmd</code> opnieuw.
          </p>
        )}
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
