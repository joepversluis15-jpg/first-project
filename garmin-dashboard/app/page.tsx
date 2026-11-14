import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { loadDashboard, PERIODS, type PeriodKey } from "@/lib/data";
import { RangeBars, SimpleBars, StackedBars, TrendLine } from "./charts";
import { SyncButton } from "./sync-button";
import { logout } from "./actions";

const PERIOD_LABELS: Record<PeriodKey, string> = { "30": "30 dagen", "90": "90 dagen", "365": "1 jaar" };

const HRV_STATUS: Record<string, string> = {
  BALANCED: "In balans",
  UNBALANCED: "Uit balans",
  LOW: "Laag",
  POOR: "Slecht",
};

const TYPE_LABELS: Record<string, string> = {
  running: "Hardlopen",
  treadmill_running: "Loopband",
  trail_running: "Trail",
  cycling: "Fietsen",
  strength_training: "Kracht",
  walking: "Wandelen",
  swimming: "Zwemmen",
  lap_swimming: "Zwemmen",
};

function Card({ title, sub, children, className = "" }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 ${className}`}>
      <h2 className="text-sm font-medium text-[var(--text-primary)]">{title}</h2>
      {sub && <p className="mb-3 text-xs text-[var(--text-muted)]">{sub}</p>}
      {!sub && <div className="mb-3" />}
      {children}
    </section>
  );
}

function Stat({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <div className="text-xs text-[var(--text-secondary)]">{label}</div>
      <div className="tabular mt-1 text-2xl font-semibold">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-[var(--text-secondary)]">{unit}</span>}
      </div>
      {note && <div className="mt-0.5 text-xs text-[var(--text-muted)]">{note}</div>}
    </div>
  );
}

const nl = (n: number | null | undefined, digits = 0) =>
  n == null ? "–" : n.toLocaleString("nl-NL", { maximumFractionDigits: digits, minimumFractionDigits: digits });

function hm(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}u ${String(m).padStart(2, "0")}m`;
}

function duration(s: number | null) {
  if (s == null) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}u ${String(m).padStart(2, "0")}m` : `${m}m`;
}

function pace(speed: number | null) {
  if (!speed) return "–";
  const secPerKm = 1000 / speed;
  return `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, "0")} /km`;
}

const fmtDateTime = new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short" });

export default async function Home({ searchParams }: PageProps<"/">) {
  await requireOwner();
  const { periode } = await searchParams;
  const period: PeriodKey = typeof periode === "string" && periode in PERIODS ? (periode as PeriodKey) : "30";
  const d = await loadDashboard(period);
  const k = d.kpi;
  const per = d.weekly ? "Weekgemiddelde" : "Per dag";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Garmin dashboard</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {d.lastSync
              ? `Laatste sync: ${new Date(d.lastSync.finished_at!).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" })}${d.lastSync.ok ? "" : " (mislukt)"}`
              : "Nog niet gesynchroniseerd"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <nav className="flex rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-0.5 text-sm" aria-label="Periode">
            {(Object.keys(PERIODS) as PeriodKey[]).map((p) => (
              <Link
                key={p}
                href={`/?periode=${p}`}
                aria-current={p === period ? "page" : undefined}
                className={`rounded-md px-3 py-1 ${p === period ? "bg-[var(--accent)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
              >
                {PERIOD_LABELS[p]}
              </Link>
            ))}
          </nav>
          <SyncButton />
          <form action={logout}>
            <button className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Uitloggen</button>
          </form>
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Calorieën / dag" value={nl(k.caloriesAvg)} unit="kcal" note={`waarvan ${nl(k.activeAvg)} actief (gem.)`} />
        <Stat label="Rusthartslag" value={nl(k.rhr?.value)} unit="bpm" note={k.rhr ? `${k.rhr.date} · gem. ${nl(k.rhrAvg)}` : undefined} />
        <Stat label="HRV afgelopen nacht" value={nl(k.hrv?.value)} unit="ms" note={k.hrv ? `${k.hrv.date} · ${HRV_STATUS[k.hrv.status ?? ""] ?? k.hrv.status ?? ""}` : undefined} />
        <Stat label="Slaap" value={k.sleep ? hm(k.sleep.hours) : "–"} note={k.sleep ? `${k.sleep.date} · score ${nl(k.sleep.score)}` : undefined} />
        <Stat label="Body Battery" value={nl(k.bodyBattery?.max)} note={k.bodyBattery ? `${k.bodyBattery.date} · laagste ${k.bodyBattery.min}` : undefined} />
        <Stat label="Hardlopen" value={nl(k.runKm, 1)} unit="km" note={`${k.runCount} loopjes · ${PERIOD_LABELS[period]}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Verbrande calorieën" sub={`${per}, in kcal`}>
          <StackedBars
            data={d.calories}
            unit=" kcal"
            series={[
              { key: "rust", name: "In rust", color: "var(--series-1)" },
              { key: "actief", name: "Actief", color: "var(--series-2)" },
            ]}
          />
        </Card>

        <Card title="Slaap" sub={`${per}, in uren`}>
          <StackedBars
            data={d.sleep}
            unit=" u"
            series={[
              { key: "diep", name: "Diep", color: "var(--series-1)" },
              { key: "rem", name: "REM", color: "var(--series-2)" },
              { key: "licht", name: "Licht", color: "var(--series-3)" },
              { key: "wakker", name: "Wakker", color: "var(--series-4)" },
            ]}
          />
          <details className="mt-2 text-xs text-[var(--text-secondary)]">
            <summary className="cursor-pointer select-none">Toon als tabel</summary>
            <div className="mt-2 max-h-64 overflow-auto">
              <table className="tabular w-full text-left">
                <thead className="sticky top-0 bg-[var(--surface-1)] text-[var(--text-muted)]">
                  <tr><th className="py-1">Nacht</th><th>Totaal</th><th>Diep</th><th>REM</th><th>Licht</th><th>Wakker</th><th>Score</th></tr>
                </thead>
                <tbody>
                  {d.sleepTable.map((s) => (
                    <tr key={s.date} className="border-t border-[var(--grid)]">
                      <td className="py-1">{s.label}</td>
                      <td>{hm(s.totaal as number)}</td>
                      <td>{hm(s.diep as number)}</td>
                      <td>{hm(s.rem as number)}</td>
                      <td>{hm(s.licht as number)}</td>
                      <td>{hm(s.wakker as number)}</td>
                      <td>{nl(s.score as number | null)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Card>

        <Card title="HRV" sub="Gemiddelde van de nacht in ms, met je normale bereik">
          <TrendLine data={d.hrv} dataKey="hrv" name="HRV" unit=" ms" band="band" bandName="Normaal bereik" />
        </Card>

        <Card title="Rusthartslag" sub={`${per}, in bpm`}>
          <TrendLine data={d.heart} dataKey="rhr" name="Rusthartslag" unit=" bpm" />
        </Card>

        <Card title="Stress" sub={`${per}, gemiddeld (0–100)`}>
          <TrendLine data={d.stress} dataKey="stress" name="Stress" domain={[0, "auto"]} />
        </Card>

        <Card title="Body Battery" sub={`${per}, laagste tot hoogste waarde`}>
          <RangeBars data={d.bodyBattery} dataKey="range" name="Body Battery" domain={[0, 100]} />
        </Card>

        <Card title="Hardlopen per week" sub="Afstand in km" className="lg:col-span-2">
          <SimpleBars data={d.runWeekly} dataKey="km" name="Afstand" unit=" km" />
        </Card>
      </div>

      <Card title="Recente activiteiten" className="mt-4">
        {d.activities.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Geen activiteiten in deze periode</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabular w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="pb-2 font-normal">Datum</th>
                  <th className="pb-2 font-normal">Activiteit</th>
                  <th className="pb-2 text-right font-normal">Afstand</th>
                  <th className="pb-2 text-right font-normal">Duur</th>
                  <th className="pb-2 text-right font-normal">Tempo</th>
                  <th className="pb-2 text-right font-normal">Hartslag</th>
                  <th className="pb-2 text-right font-normal">kcal</th>
                </tr>
              </thead>
              <tbody>
                {d.activities.map((a) => {
                  const isRun = a.type_key?.includes("running");
                  return (
                    <tr key={a.activity_id} className="border-t border-[var(--grid)]">
                      <td className="py-2 pr-3 text-[var(--text-secondary)]">
                        {fmtDateTime.format(new Date(String(a.start_time_local).replace(" ", "T")))}
                      </td>
                      <td className="py-2 pr-3">
                        <div>{a.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{TYPE_LABELS[a.type_key ?? ""] ?? a.type_key}</div>
                      </td>
                      <td className="py-2 text-right">{a.distance_m ? `${nl(a.distance_m / 1000, 2)} km` : "–"}</td>
                      <td className="py-2 text-right">{duration(a.duration_s)}</td>
                      <td className="py-2 text-right">{isRun ? pace(a.avg_speed) : "–"}</td>
                      <td className="py-2 text-right">{a.avg_hr ? `${a.avg_hr} bpm` : "–"}</td>
                      <td className="py-2 text-right">{nl(a.calories)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
