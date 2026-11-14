export const nl = (n: number | null | undefined, digits = 0) =>
  n == null ? "–" : n.toLocaleString("nl-NL", { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function hm(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}u ${String(m).padStart(2, "0")}m`;
}

export function duration(s: number | null) {
  if (s == null) return "–";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}u ${String(m).padStart(2, "0")}m` : `${m}m`;
}

export function paceFromSeconds(secPerKm: number | null) {
  if (!secPerKm) return "–";
  let min = Math.floor(secPerKm / 60);
  let sec = Math.round(secPerKm % 60);
  if (sec === 60) {
    min += 1;
    sec = 0;
  }
  return `${min}:${String(sec).padStart(2, "0")} /km`;
}

export const pace = (speed: number | null) => (speed ? paceFromSeconds(1000 / speed) : "–");

export const TYPE_LABELS: Record<string, string> = {
  running: "Hardlopen",
  treadmill_running: "Loopband",
  trail_running: "Trail",
  cycling: "Fietsen",
  strength_training: "Kracht",
  walking: "Wandelen",
  swimming: "Zwemmen",
  lap_swimming: "Zwemmen",
};

export const fmtActivityDate = new Intl.DateTimeFormat("nl-NL", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
