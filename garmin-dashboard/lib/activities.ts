import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export const ACTIVITY_TYPES = {
  alles: "Alles",
  hardlopen: "Hardlopen",
  kracht: "Kracht",
  overig: "Overig",
} as const;
export type ActivityType = keyof typeof ACTIVITY_TYPES;

export const SORTS = {
  nieuw: "Nieuwste eerst",
  oud: "Oudste eerst",
  afstand: "Langste afstand",
  duur: "Langste duur",
  tempo: "Snelste tempo",
} as const;
export type SortKey = keyof typeof SORTS;

export type ActivityFilters = {
  type: ActivityType;
  van: string;
  tot: string;
  minKm: string;
  maxKm: string;
  minMin: string;
  maxMin: string;
  sort: SortKey;
};

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v !== "" && Number.isFinite(n) && n >= 0 ? String(n) : "";
};

// Reads the filters from the URL; anything invalid is simply ignored.
export function parseFilters(params: Params): ActivityFilters {
  const type = one(params.type);
  const sort = one(params.sort);
  return {
    type: type in ACTIVITY_TYPES ? (type as ActivityType) : "hardlopen",
    van: date(one(params.van)),
    tot: date(one(params.tot)),
    minKm: num(one(params.minKm)),
    maxKm: num(one(params.maxKm)),
    minMin: num(one(params.minMin)),
    maxMin: num(one(params.maxMin)),
    sort: sort in SORTS ? (sort as SortKey) : "nieuw",
  };
}

const LIMIT = 500;

export async function loadActivities(f: ActivityFilters) {
  let q = supabaseAdmin()
    .from("garmin_activities")
    .select(
      "activity_id,name,type_key,start_time_local,distance_m,duration_s,calories,avg_hr,max_hr,avg_speed,elevation_gain,training_load",
      { count: "exact" },
    );

  if (f.type === "hardlopen") q = q.ilike("type_key", "%running%");
  if (f.type === "kracht") q = q.eq("type_key", "strength_training");
  if (f.type === "overig") q = q.not("type_key", "ilike", "%running%").neq("type_key", "strength_training");

  if (f.van) q = q.gte("start_time_local", `${f.van}T00:00:00`);
  if (f.tot) q = q.lte("start_time_local", `${f.tot}T23:59:59`);
  if (f.minKm) q = q.gte("distance_m", Number(f.minKm) * 1000);
  if (f.maxKm) q = q.lte("distance_m", Number(f.maxKm) * 1000);
  if (f.minMin) q = q.gte("duration_s", Number(f.minMin) * 60);
  if (f.maxMin) q = q.lte("duration_s", Number(f.maxMin) * 60);

  const order: Record<SortKey, [string, boolean]> = {
    nieuw: ["start_time_local", false],
    oud: ["start_time_local", true],
    afstand: ["distance_m", false],
    duur: ["duration_s", false],
    tempo: ["avg_speed", false],
  };
  const [col, ascending] = order[f.sort];
  q = q.order(col, { ascending, nullsFirst: false }).order("start_time_local", { ascending: false }).limit(LIMIT);

  const { data, count, error } = await q;
  if (error) throw new Error(error.message);
  const rows = data ?? [];

  // Totals over the rows shown (all of them unless more than LIMIT match).
  const sum = (k: "distance_m" | "duration_s" | "calories") => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
  const withHr = rows.filter((r) => r.avg_hr);
  const runs = rows.filter((r) => r.type_key?.includes("running") && r.distance_m && r.duration_s);
  const runDist = runs.reduce((s, r) => s + r.distance_m!, 0);
  const runTime = runs.reduce((s, r) => s + (r.duration_s ?? 0), 0);

  return {
    rows,
    total: count ?? rows.length,
    limited: (count ?? 0) > LIMIT,
    totals: {
      km: sum("distance_m") / 1000,
      seconds: sum("duration_s"),
      kcal: sum("calories"),
      avgHr: withHr.length ? Math.round(withHr.reduce((s, r) => s + r.avg_hr!, 0) / withHr.length) : null,
      // Average pace over all runs: total time / total distance.
      paceSecPerKm: runDist ? runTime / (runDist / 1000) : null,
    },
  };
}
