import { requireOwner } from "@/lib/auth";
import { activeSave, analyze, focusOf, listSaves } from "@/lib/fm";
import { FOCUS } from "@/lib/potential";
import { shortDate } from "@/lib/format";
import { logout } from "../actions";
import { localMode } from "@/lib/local";
import { unsyncedSaveTime } from "@/lib/sync-status";
import { Nav } from "./nav";
import { SaveSelect, SettingSelect, StopButton, SyncButton } from "./controls";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  const [saves, save] = await Promise.all([listSaves(), activeSave()]);
  const [unsynced, a] = save ? await Promise.all([unsyncedSaveTime(save.name, save.synced_at), analyze(save)]) : [null, null];
  const when = (d: Date | string) =>
    new Date(d).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });

  return (
    <div className="flex-1 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)]">
      {/* Zijbalk: wie, waar, en de instellingen die voor elke pagina gelden. Op een smal scherm een balk bovenaan. */}
      <header className="sidebar flex flex-wrap items-center gap-3 px-3 py-3 lg:sticky lg:top-0 lg:h-[calc(100vh/var(--zoom))] lg:flex-col lg:flex-nowrap lg:items-stretch lg:overflow-y-auto">
        <div className="min-w-0 px-2.5">
          <div className="truncate text-[17px] font-semibold leading-tight">{save ? save.managed_club_name : "FM Assistent"}</div>
          {save && <div className="text-xs text-[var(--text-muted)]">{shortDate(save.in_game_date)}</div>}
        </div>
        <Nav />
        {a && save && (
          <div className="flex flex-wrap gap-2 lg:mt-2 lg:flex-col lg:flex-nowrap lg:border-t lg:border-[var(--border)] lg:pt-3">
            {a.tactics.length > 1 && (
              <SettingSelect stack label="Tactiek" setting="tactic" value={a.tactic?.name ?? ""} options={a.tactics.map((t) => ({ value: t, label: t }))} />
            )}
            <SettingSelect stack label="Focus: nu of later" setting="focus" value={focusOf(save)} options={Object.entries(FOCUS).map(([value, f]) => ({ value, label: f.label }))} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 lg:mt-auto lg:flex-col lg:flex-nowrap lg:items-stretch">
          {save && <SaveSelect saves={saves.map((s) => ({ id: s.id, name: s.name }))} current={save.id} />}
          {localMode() && <div className="flex gap-2"><SyncButton /><StopButton /></div>}
          {save && <div className="px-1 text-[11px] leading-tight text-[var(--text-muted)]">Gesynct {save.synced_at ? when(save.synced_at) : "nooit"}</div>}
          {!localMode() && (
            <form action={logout}>
              <button className="px-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Uitloggen</button>
            </form>
          )}
        </div>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-[1720px] px-4 py-3">
        {unsynced && (
          <p className="mb-2 rounded-lg bg-[var(--warn-bg)] px-4 py-1.5 text-center text-xs">
            Je save van {when(unsynced)} staat nog niet in de database. Klik op <strong>Sync</strong>,
            of controleer of het venster <strong>FM Assistent sync</strong> nog draait.
          </p>
        )}
        {save ? children : (
          <div className="card p-6 text-sm text-[var(--text-secondary)]">
            Nog geen save gesynct. Start het sync-programma op je pc: <code>uv run fm_sync.py watch</code> in de map <code>fm-assistent/sync</code>.
          </div>
        )}
      </main>
    </div>
  );
}
