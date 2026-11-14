import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { ACTIVITY_TYPES, SORTS, loadActivities, parseFilters } from "@/lib/activities";
import { TypeSwitch } from "./type-switch";
import { TYPE_LABELS, duration, fmtActivityDate, nl, pace, paceFromSeconds } from "@/lib/format";

const inputCls =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]";
const labelCls = "mb-1 block text-xs text-[var(--text-secondary)]";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <div className="text-xs text-[var(--text-secondary)]">{label}</div>
      <div className="tabular mt-1 text-xl font-semibold">{value}</div>
    </div>
  );
}

export default async function ActivitiesPage({ searchParams }: PageProps<"/activiteiten">) {
  await requireOwner();
  const f = parseFilters(await searchParams);
  const { rows, total, limited, totals } = await loadActivities(f);
  const isStrength = f.type === "kracht";
  const showRunStats = f.type === "hardlopen" || f.type === "alles";
  const activeFilters = [f.van, f.tot, f.minKm, f.maxKm, f.minMin, f.maxMin].some(Boolean);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-semibold">Activiteiten</h1>
        </div>
      </header>

      <form method="get" className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
        <fieldset className="mb-4">
          <legend className={labelCls}>Soort</legend>
          <TypeSwitch options={ACTIVITY_TYPES} current={f.type} />
        </fieldset>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div>
            <label htmlFor="van" className={labelCls}>Van</label>
            <input id="van" name="van" type="date" defaultValue={f.van} className={inputCls} />
          </div>
          <div>
            <label htmlFor="tot" className={labelCls}>Tot en met</label>
            <input id="tot" name="tot" type="date" defaultValue={f.tot} className={inputCls} />
          </div>
          <div>
            <label htmlFor="minKm" className={labelCls}>Afstand min (km)</label>
            <input id="minKm" name="minKm" type="number" min="0" step="0.1" inputMode="decimal" defaultValue={f.minKm} className={inputCls} />
          </div>
          <div>
            <label htmlFor="maxKm" className={labelCls}>Afstand max (km)</label>
            <input id="maxKm" name="maxKm" type="number" min="0" step="0.1" inputMode="decimal" defaultValue={f.maxKm} className={inputCls} />
          </div>
          <div>
            <label htmlFor="minMin" className={labelCls}>Duur min (minuten)</label>
            <input id="minMin" name="minMin" type="number" min="0" step="1" inputMode="numeric" defaultValue={f.minMin} className={inputCls} />
          </div>
          <div>
            <label htmlFor="maxMin" className={labelCls}>Duur max (minuten)</label>
            <input id="maxMin" name="maxMin" type="number" min="0" step="1" inputMode="numeric" defaultValue={f.maxMin} className={inputCls} />
          </div>
          <div>
            <label htmlFor="sort" className={labelCls}>Sorteren</label>
            <select id="sort" name="sort" defaultValue={f.sort} className={inputCls}>
              {Object.entries(SORTS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white">
              Filteren
            </button>
            <Link
              href={`/activiteiten?type=${f.type}`}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
            >
              Wissen
            </Link>
          </div>
        </div>
        {isStrength && (f.minKm || f.maxKm) && (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Krachttrainingen hebben geen afstand, dus met een afstandsfilter vind je er geen.
          </p>
        )}
      </form>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Aantal" value={nl(total)} />
        {!isStrength && <Stat label="Totale afstand" value={`${nl(totals.km, 1)} km`} />}
        <Stat label="Totale tijd" value={duration(totals.seconds)} />
        {showRunStats && <Stat label="Gem. looptempo" value={paceFromSeconds(totals.paceSecPerKm)} />}
        <Stat label="Gem. hartslag" value={totals.avgHr ? `${totals.avgHr} bpm` : "–"} />
        {isStrength && <Stat label="Calorieën" value={`${nl(totals.kcal)} kcal`} />}
      </div>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
        <h2 className="mb-3 text-sm font-medium">
          {total === 0 ? "Geen activiteiten gevonden" : `${nl(total)} ${total === 1 ? "activiteit" : "activiteiten"}`}
          {activeFilters && <span className="font-normal text-[var(--text-muted)]"> met deze filters</span>}
        </h2>
        {limited && (
          <p className="mb-3 text-xs text-[var(--text-muted)]">Alleen de eerste 500 worden getoond; maak de filters strenger.</p>
        )}
        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="tabular w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-[var(--text-muted)]">
                <tr>
                  <th className="pb-2 font-normal">Datum</th>
                  <th className="pb-2 font-normal">Activiteit</th>
                  <th className="pb-2 text-right font-normal">Afstand</th>
                  <th className="pb-2 text-right font-normal">Duur</th>
                  <th className="pb-2 text-right font-normal">Tempo</th>
                  <th className="pb-2 text-right font-normal">Hartslag</th>
                  <th className="pb-2 text-right font-normal">Hoogtem.</th>
                  <th className="pb-2 text-right font-normal">kcal</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const isRun = a.type_key?.includes("running");
                  return (
                    <tr key={a.activity_id} className="border-t border-[var(--grid)]">
                      <td className="py-2 pr-3 whitespace-nowrap text-[var(--text-secondary)]">
                        {fmtActivityDate.format(new Date(String(a.start_time_local).replace(" ", "T")))}
                      </td>
                      <td className="py-2 pr-3">
                        <div>{a.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{TYPE_LABELS[a.type_key ?? ""] ?? a.type_key}</div>
                      </td>
                      <td className="py-2 text-right">{a.distance_m ? `${nl(a.distance_m / 1000, 2)} km` : "–"}</td>
                      <td className="py-2 text-right">{duration(a.duration_s)}</td>
                      <td className="py-2 text-right">{isRun ? pace(a.avg_speed) : "–"}</td>
                      <td className="py-2 text-right">{a.avg_hr ? `${a.avg_hr} bpm` : "–"}</td>
                      <td className="py-2 text-right">{a.elevation_gain ? `${nl(a.elevation_gain)} m` : "–"}</td>
                      <td className="py-2 text-right">{nl(a.calories)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
