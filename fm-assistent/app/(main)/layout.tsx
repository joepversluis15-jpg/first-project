import { requireOwner } from "@/lib/auth";
import { activeSave, analyze, competitionName, listSaves } from "@/lib/fm";
import { FORMATIONS } from "@/lib/scoring";
import { shortDate } from "@/lib/format";
import { logout } from "../actions";
import { localMode } from "@/lib/local";
import { unsyncedSaveTime } from "@/lib/sync-status";
import { Nav } from "./nav";
import { SaveSelect, SettingSelect, SyncButton } from "./controls";

export default async function MainLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  const [saves, save] = await Promise.all([listSaves(), activeSave()]);
  const [unsynced, a] = save ? await Promise.all([unsyncedSaveTime(save.name, save.synced_at), analyze(save)]) : [null, null];
  const when = (d: Date | string) =>
    new Date(d).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });

  return (
    <>
      {/* Eén compacte, vaste balk: wie, waar, en de instellingen die voor elke pagina gelden. */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--page)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <div className="min-w-0">
            <div className="truncate text-base font-semibold leading-tight">{save ? save.managed_club_name : "FM Assistent"}</div>
            {save && (
              <div className="text-[11px] leading-tight text-[var(--text-muted)]" title={save.synced_at ? `Gesynct ${when(save.synced_at)}` : "Nooit gesynct"}>
                {shortDate(save.in_game_date)} · gesynct {save.synced_at ? when(save.synced_at) : "nooit"}
              </div>
            )}
          </div>
          <Nav />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {a && save && (
              <>
                <SettingSelect label="Formatie" setting="formation" value={a.formation} options={Object.keys(FORMATIONS).map((f) => ({ value: f, label: f }))} />
                <SettingSelect
                  label="Vergelijk met"
                  setting="competition_id"
                  value={save.settings.competition_id ? String(save.settings.competition_id) : ""}
                  options={[
                    { value: "", label: `vs ${competitionName(a.competition.competition_id)} (auto)` },
                    ...a.competitions.filter((c) => c.standings.length >= 20).map((c) => ({ value: String(c.competition_id), label: `vs ${competitionName(c.competition_id)}` })),
                  ]}
                />
              </>
            )}
            {save && <SaveSelect saves={saves.map((s) => ({ id: s.id, name: s.name }))} current={save.id} />}
            {localMode() && <SyncButton />}
            {!localMode() && (
              <form action={logout}>
                <button className="px-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Uitloggen</button>
              </form>
            )}
          </div>
        </div>
        {unsynced && (
          <p className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-1 text-center text-xs">
            Je save van {when(unsynced)} staat nog niet in de database. Klik op <strong>Sync</strong>,
            of controleer of het venster <strong>FM Assistent sync</strong> nog draait.
          </p>
        )}
      </header>
      <main className="mx-auto w-full max-w-[1500px] px-4 py-4">
        {save ? children : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-6 text-sm text-[var(--text-secondary)]">
            Nog geen save gesynct. Start het sync-programma op je pc: <code>uv run fm_sync.py watch</code> in de map <code>fm-assistent/sync</code>.
          </div>
        )}
      </main>
    </>
  );
}
