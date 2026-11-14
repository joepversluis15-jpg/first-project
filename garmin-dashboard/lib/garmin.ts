import "server-only";
import { supabaseAdmin } from "./supabase/admin";

const BASE = "https://personal.connectapi.garmin.com";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

async function getToken(): Promise<string> {
  const key = process.env.GARMIN_API_KEY;
  if (!key) throw new Error("GARMIN_API_KEY ontbreekt");
  const res = await fetch(
    `${BASE}/personalapitoken-service/personal-api/personal-api-key/token`,
    { method: "POST", headers: { Authorization: `ApiKey ${key}` }, cache: "no-store" },
  );
  if (!res.ok) throw new Error(`Garmin token mislukt (HTTP ${res.status}). Is de API key verlopen?`);
  return (await res.text()).trim();
}

async function get(token: string, path: string): Promise<Json> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Garmin ${path.split("?")[0]} gaf HTTP ${res.status}`);
  return res.json();
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const int = (v: unknown) => (typeof v === "number" ? Math.round(v) : null);
const ms = (v: unknown) => (typeof v === "number" ? new Date(v).toISOString() : null);

async function upsert(table: string, rows: Json[], key: string) {
  if (!rows.length) return 0;
  const db = supabaseAdmin();
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 200), { onConflict: key });
    if (error) throw new Error(`Opslaan in ${table} mislukt: ${error.message}`);
  }
  return rows.length;
}

async function syncDaily(t: string, from: string, to: string) {
  const json = await get(t, `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`);
  const rows = (json.data ?? []).map((d: Json) => ({
    calendar_date: d.calendarDate,
    calories_total: int(d.calories?.burnedTotal),
    calories_active: int(d.calories?.burnedActive),
    calories_resting: int(d.calories?.burnedResting),
    resting_hr: int(d.heartRate?.restingValue),
    min_hr: int(d.heartRate?.minValue),
    max_hr: int(d.heartRate?.maxValue),
    stress_avg: d.stress?.avgLevel >= 0 ? int(d.stress?.avgLevel) : null,
    stress_max: d.stress?.maxLevel >= 0 ? int(d.stress?.maxLevel) : null,
    body_battery_min: int(d.bodyBattery?.minValue),
    body_battery_max: int(d.bodyBattery?.maxValue),
    body_battery_charged: int(d.bodyBattery?.chargedValue),
    body_battery_drained: int(d.bodyBattery?.drainedValue),
    intensity_moderate: int(d.intensityMinutes?.moderate),
    intensity_vigorous: int(d.intensityMinutes?.vigorous),
    raw: d,
    updated_at: new Date().toISOString(),
  }));
  return upsert("garmin_daily", rows, "calendar_date");
}

async function syncHrv(t: string, from: string, to: string) {
  const json = await get(t, `/hrv-service/hrv/daily/${from}/${to}`);
  const rows = (json.hrvSummaries ?? []).map((h: Json) => ({
    calendar_date: h.calendarDate,
    last_night_avg: int(h.lastNightAvg),
    weekly_avg: int(h.weeklyAvg),
    last_night_5min_high: int(h.lastNight5MinHigh),
    baseline_low: int(h.baseline?.balancedLow),
    baseline_high: int(h.baseline?.balancedUpper),
    status: h.status ?? null,
    raw: h,
    updated_at: new Date().toISOString(),
  }));
  return upsert("garmin_hrv", rows, "calendar_date");
}

// The sleep endpoint accepts at most ~30 days per request.
async function syncSleep(t: string, fromDate: Date, toDate: Date) {
  let total = 0;
  for (let start = fromDate; start <= toDate; start = addDays(start, 28)) {
    const end = addDays(start, 27) < toDate ? addDays(start, 27) : toDate;
    const list: Json[] = await get(
      t,
      `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${iso(start)}&endDate=${iso(end)}`,
    );
    const rows = (Array.isArray(list) ? list : [])
      .filter((s) => s.sleepTimeSeconds > 0)
      .map((s) => ({
        calendar_date: s.calendarDate,
        sleep_seconds: int(s.sleepTimeSeconds),
        deep_seconds: int(s.deepSleepSeconds),
        light_seconds: int(s.lightSleepSeconds),
        rem_seconds: int(s.remSleepSeconds),
        awake_seconds: int(s.awakeSleepSeconds),
        sleep_score: int(s.sleepScores?.overall?.value),
        sleep_score_qualifier: s.sleepScores?.overall?.qualifierKey ?? null,
        avg_hr: int(s.avgHeartRate),
        avg_sleep_stress: int(s.avgSleepStress),
        sleep_start: ms(s.sleepStartTimestampGMT),
        sleep_end: ms(s.sleepEndTimestampGMT),
        raw: s,
        updated_at: new Date().toISOString(),
      }));
    total += await upsert("garmin_sleep", rows, "calendar_date");
  }
  return total;
}

async function syncActivities(t: string, from: string, to: string) {
  let total = 0;
  for (let start = 0; ; start += 100) {
    const list: Json[] = await get(
      t,
      `/activitylist-service/activities/search/activities?limit=100&start=${start}&startDate=${from}&endDate=${to}`,
    );
    if (!Array.isArray(list) || list.length === 0) break;
    const rows = list.map((a) => ({
      activity_id: a.activityId,
      name: a.activityName ?? null,
      type_key: a.activityType?.typeKey ?? null,
      start_time_local: a.startTimeLocal ?? null,
      start_time_gmt: a.startTimeGMT ? `${a.startTimeGMT.replace(" ", "T")}Z` : null,
      distance_m: a.distance ?? null,
      duration_s: a.duration ?? null,
      moving_duration_s: a.movingDuration ?? null,
      calories: int(a.calories),
      avg_hr: int(a.averageHR),
      max_hr: int(a.maxHR),
      avg_speed: a.averageSpeed ?? null,
      elevation_gain: a.elevationGain ?? null,
      aerobic_te: a.aerobicTrainingEffect ?? null,
      anaerobic_te: a.anaerobicTrainingEffect ?? null,
      training_load: a.activityTrainingLoad ?? null,
      location_name: a.locationName ?? null,
      raw: a,
      updated_at: new Date().toISOString(),
    }));
    total += await upsert("garmin_activities", rows, "activity_id");
    if (list.length < 100) break;
  }
  return total;
}

// Pulls the last `days` days from Garmin and upserts them into Supabase.
export async function syncGarmin(days: number) {
  const db = supabaseAdmin();
  const { data: run } = await db.from("garmin_sync_runs").insert({}).select("id").single();
  const toDate = new Date();
  const fromDate = addDays(toDate, -(days - 1));
  const from = iso(fromDate);
  const to = iso(toDate);
  try {
    const token = await getToken();
    const counts = {
      dagen: await syncDaily(token, from, to),
      hrv: await syncHrv(token, from, to),
      slaap: await syncSleep(token, fromDate, toDate),
      activiteiten: await syncActivities(token, from, to),
    };
    const message = `${from} t/m ${to}: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}`;
    if (run) await db.from("garmin_sync_runs").update({ finished_at: new Date().toISOString(), ok: true, message }).eq("id", run.id);
    return { ok: true as const, message };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (run) await db.from("garmin_sync_runs").update({ finished_at: new Date().toISOString(), ok: false, message }).eq("id", run.id);
    return { ok: false as const, message };
  }
}
