import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export const PERIODS = { "30": 30, "90": 90, "365": 365 } as const;
export type PeriodKey = keyof typeof PERIODS;

export type Point = { date: string; label: string; [k: string]: number | string | number[] | null };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

// Monday of the ISO week for a yyyy-mm-dd string.
function weekStart(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return isoDay(new Date(d.getTime() - dow * 86_400_000));
}

const fmtDay = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" });
const label = (date: string) => fmtDay.format(new Date(`${date}T00:00:00Z`));

// Long periods are averaged per week so bars stay readable.
function bucket(rows: Point[], keys: string[], weekly: boolean): Point[] {
  if (!weekly) return rows;
  const groups = new Map<string, Point[]>();
  for (const r of rows) {
    const w = weekStart(r.date);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w)!.push(r);
  }
  return [...groups.entries()].map(([w, list]) => {
    const out: Point = { date: w, label: `wk ${label(w)}` };
    for (const k of keys) {
      const vals = list.map((r) => r[k]).filter((v): v is number => typeof v === "number");
      out[k] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
    }
    return out;
  });
}

export async function loadDashboard(period: PeriodKey) {
  const days = PERIODS[period];
  const weekly = days > 90;
  const from = isoDay(new Date(Date.now() - (days - 1) * 86_400_000));
  const db = supabaseAdmin();

  const [daily, hrv, sleep, acts, lastSync] = await Promise.all([
    db.from("garmin_daily")
      .select("calendar_date,calories_total,calories_active,calories_resting,resting_hr,stress_avg,body_battery_min,body_battery_max")
      .gte("calendar_date", from).order("calendar_date"),
    db.from("garmin_hrv")
      .select("calendar_date,last_night_avg,baseline_low,baseline_high,status")
      .gte("calendar_date", from).order("calendar_date"),
    db.from("garmin_sleep")
      .select("calendar_date,sleep_seconds,deep_seconds,light_seconds,rem_seconds,awake_seconds,sleep_score")
      .gte("calendar_date", from).order("calendar_date"),
    db.from("garmin_activities")
      .select("activity_id,name,type_key,start_time_local,distance_m,duration_s,calories,avg_hr,avg_speed,training_load")
      .gte("start_time_local", from).order("start_time_local", { ascending: false }),
    db.from("garmin_sync_runs").select("finished_at,ok,message")
      .not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  for (const r of [daily, hrv, sleep, acts]) if (r.error) throw new Error(r.error.message);

  // Without a recorded night Garmin's resting HR comes from daytime only and is far
  // too high (80-100+), so we only trust it on days that have sleep data.
  const sleptOn = new Set((sleep.data ?? []).filter((s) => s.sleep_seconds).map((s) => s.calendar_date));
  const dailyRows: Point[] = (daily.data ?? []).map((d) => ({
    date: d.calendar_date,
    label: label(d.calendar_date),
    rust: d.calories_resting,
    actief: d.calories_active,
    totaal: d.calories_total,
    rhr: sleptOn.has(d.calendar_date) ? d.resting_hr : null,
    stress: d.stress_avg,
    bbMin: d.body_battery_min,
    bbMax: d.body_battery_max,
  }));

  const hrvRows: Point[] = (hrv.data ?? []).map((h) => ({
    date: h.calendar_date,
    label: label(h.calendar_date),
    hrv: h.last_night_avg,
    low: h.baseline_low,
    high: h.baseline_high,
  }));

  const h = (s: number | null) => (s == null ? null : Math.round((s / 3600) * 100) / 100);
  const sleepRows: Point[] = (sleep.data ?? []).map((s) => ({
    date: s.calendar_date,
    label: label(s.calendar_date),
    diep: h(s.deep_seconds),
    rem: h(s.rem_seconds),
    licht: h(s.light_seconds),
    wakker: h(s.awake_seconds),
    totaal: h(s.sleep_seconds),
    score: s.sleep_score,
  }));

  const activities = acts.data ?? [];
  const runs = activities.filter((a) => a.type_key?.includes("running"));
  const runWeeks = new Map<string, number>();
  for (const r of runs) {
    const w = weekStart(String(r.start_time_local).slice(0, 10));
    runWeeks.set(w, (runWeeks.get(w) ?? 0) + (r.distance_m ?? 0) / 1000);
  }
  const runWeekly: Point[] = [];
  for (let w = weekStart(from); w <= isoDay(new Date()); ) {
    runWeekly.push({ date: w, label: label(w), km: Math.round((runWeeks.get(w) ?? 0) * 10) / 10 });
    w = isoDay(new Date(new Date(`${w}T00:00:00Z`).getTime() + 7 * 86_400_000));
  }

  const avg = (rows: Point[], k: string) => {
    const v = rows.map((r) => r[k]).filter((x): x is number => typeof x === "number");
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const last = <T,>(arr: T[], pred: (x: T) => boolean) => [...arr].reverse().find(pred);

  const lastHrv = last(hrv.data ?? [], (x) => x.last_night_avg != null);
  const lastSleep = last(sleepRows, (x) => x.totaal != null);
  const lastDaily = last(dailyRows, (x) => x.rhr != null);
  const lastBb = last(dailyRows, (x) => x.bbMax != null);

  return {
    weekly,
    calories: bucket(dailyRows, ["rust", "actief", "totaal"], weekly),
    heart: bucket(dailyRows, ["rhr"], weekly),
    stress: bucket(dailyRows, ["stress"], weekly),
    bodyBattery: bucket(dailyRows, ["bbMin", "bbMax"], weekly).map((p) => ({
      ...p,
      range: typeof p.bbMin === "number" && typeof p.bbMax === "number" ? [p.bbMin, p.bbMax] : null,
    })),
    hrv: bucket(hrvRows, ["hrv", "low", "high"], weekly).map((p) => ({
      ...p,
      band: typeof p.low === "number" && typeof p.high === "number" ? [p.low, p.high] : null,
    })),
    sleep: bucket(sleepRows, ["diep", "rem", "licht", "wakker", "totaal", "score"], weekly),
    sleepTable: [...sleepRows].reverse(),
    runWeekly,
    activities: activities.slice(0, 25),
    kpi: {
      // Today is still in progress, so leave it out of the averages.
      caloriesAvg: avg(dailyRows.filter((r) => r.date !== isoDay(new Date())), "totaal"),
      activeAvg: avg(dailyRows.filter((r) => r.date !== isoDay(new Date())), "actief"),
      rhr: lastDaily ? { value: lastDaily.rhr as number, date: lastDaily.label } : null,
      rhrAvg: avg(dailyRows, "rhr"),
      hrv: lastHrv ? { value: lastHrv.last_night_avg as number, status: lastHrv.status as string | null, date: label(lastHrv.calendar_date) } : null,
      sleep: lastSleep ? { hours: lastSleep.totaal as number, score: lastSleep.score as number | null, date: lastSleep.label } : null,
      bodyBattery: lastBb ? { max: lastBb.bbMax as number, min: lastBb.bbMin as number, date: lastBb.label } : null,
      runKm: Math.round(runs.reduce((s, r) => s + (r.distance_m ?? 0), 0) / 100) / 10,
      runCount: runs.length,
    },
    lastSync: lastSync.data ?? null,
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
