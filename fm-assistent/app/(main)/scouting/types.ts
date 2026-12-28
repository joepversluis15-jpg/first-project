import type { Axis } from "@/lib/profile";
import type { Reason } from "@/lib/scoring";
import type { RoleScore } from "@/lib/scouted";
import type { Mode, Tone } from "@/lib/replace";
import type { Verdict } from "@/lib/verdict";

export type CardRating = {
  key: string; /** plek in de tactiek, om hem daar weg te halen */ slot: string; label: string; now: number; low: number; high: number; future: number | null; total: number; pct: number | null; futurePct: number | null; coverage: number;
  verdict: Verdict; gainNow: number | null; gainLater: number | null; starter: string | null; starterUid: number | null; goals: number; reasons: Reason[]; missing: string | null;
  radar: { him: Axis[]; mine: Axis[] | null };
};
export type Place = { slot: string; label: string };
export type CardData = {
  id: string; uid: number | null; name: string; age: number | null; club: string | null; positions: string;
  caStars: number | null; paStars: number | null; shortlist: boolean; note: string; price: string | null; amount: number | null;
  /** per week */ wage: string | null; contractEnd: string | null; seen: string; inPlan: boolean;
  /** elke rol van je tactiek, ook waar hij volgens het rapport niet speelt */ every: RoleScore[];
  ratings: CardRating[]; facts: [string, string][]; scoutNote: string | null;
  /** rollen waar jij hem weghaalde */ off: Place[];
  /** waarom hij geen score heeft, voor als er geen beoordelingen zijn */
  unrated: string;
};
/** Een speler op één plek in je tactiek: wat je aanvinkt. */
export type Pair = Place & { id: string; name: string };
export const pairKey = (p: Pair) => `${p.id}|${p.slot}|${p.label}`;
/** Een rol uit je tactiek met de basisspeler die een aankoop zou vervangen. */
export type RoleSpot = {
  key: string; label: string; title: string;
  /** wat op deze rol het meest oplevert, met het gemiddelde van de basisspelers in je competitie */ seek: { label: string; norm: number }[];
  starter: { uid: number; name: string; now: number | null; pct: number | null } | null;
  /** wie daar over drie jaar jouw zwakste is */ later: { name: string; score: number | null; pct: number | null } | null;
  /** vanaf hier hoor je bij de beste 25% van je competitie */ top: number;
};
/** Eén plek in je elf, met hoe hard je daar iemand nodig hebt. */
export type Need = {
  n: number; role: string; label: string; title: string; age: number | null; contractEnd: string | null; top: number;
  now: { uid: number; name: string; score: number; pct: number | null } | null; later: { uid: number; name: string; score: number; pct: number | null } | null;
  /** doelsaldo per seizoen dat je mist tegenover de beste 25% */ goals: Record<Mode, number>;
  why: { text: string; tone: Tone; loan: boolean };
};
export const MODES: [Mode, string][] = [["samen", "Nu en later"], ["nu", "Nu"], ["later", "Over 3 jaar"]];
/** Winst op jouw speler: nu, over drie jaar, of allebei gewogen. */
export const gain = (r: CardRating, mode: Mode) => (mode === "nu" ? r.gainNow : mode === "later" ? r.gainLater : r.starter ? r.verdict.diff : null);
/** Een lege plek vullen gaat voor alles; onbekende groei komt onderaan. */
export const gainOrder = (r: CardRating, mode: Mode) => gain(r, mode) ?? (mode === "later" && r.future == null ? -99 : 99);
/** Waar de lijst op sorteert: het grote cijfer dat je ziet. De winst verschilt per positie, dus die geeft een volgorde die niet klopt met de scores. */
export const sortScore = (r: Pick<CardRating, "now" | "future" | "total">, mode: Mode): number | null => (mode === "nu" ? r.now : mode === "later" ? r.future : r.total);
export const gainColor = (d: number | null) => (d == null || Math.abs(d) < 0.3 ? "var(--text-secondary)" : d > 0 ? "var(--good)" : "var(--critical)");
export const NEED_COLOR: Record<Tone, string> = { goed: "var(--good)", let: "var(--series-4)", slecht: "var(--critical)" };
export type PlanIds = { out: number[]; in: string[] };
/** Een speler op één rol: wat lijst, kaart en bord tonen. */
export type Fit = { c: CardData; r: CardRating };

export const TONE = { goed: "var(--good)", neutraal: "var(--text-secondary)", slecht: "var(--critical)" };
/** "Micky van de Ven" -> "van de Ven" */
export const last = (name: string) => name.split(" ").slice(1).join(" ") || name;
export const month = (iso: string | null) => (iso ? iso.slice(0, 7).split("-").reverse().join("-") : "–");
