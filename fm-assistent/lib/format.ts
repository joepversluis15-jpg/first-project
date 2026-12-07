export const nl = (x: number, digits = 0) =>
  x.toLocaleString("nl-NL", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function money(x: number | null | undefined): string {
  if (x == null) return "–";
  if (Math.abs(x) >= 1_000_000) return `£${nl(x / 1_000_000, 1)} mln`;
  if (Math.abs(x) >= 1_000) return `£${nl(x / 1_000, 0)}k`;
  return `£${nl(x)}`;
}

export const pct10k = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x / 100)}%`);

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
}

export const signed = (x: number, digits = 1) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${nl(Math.abs(x), digits)}`;

const STATUS: Record<string, string> = {
  STAR_PLAYER: "Sterspeler", IMPORTANT_PLAYER: "Belangrijk", REGULAR_STARTER: "Basisspeler",
  SQUAD_PLAYER: "Selectiespeler", FRINGE_PLAYER: "Randgeval", BREAKTHROUGH_PROSPECT: "Doorbraaktalent",
  FUTURE_PROSPECT: "Toekomsttalent", YOUNGSTER: "Jeugdspeler", NOT_NEEDED: "Niet nodig",
  FIRST_CHOICE_GOALKEEPER: "Eerste keeper", BACKUP: "Reserve", CUP_GOALKEEPER: "Bekerkeeper",
};
export const squadStatus = (s: string | null) => (s ? STATUS[s] ?? s.toLowerCase().replaceAll("_", " ") : "–");
