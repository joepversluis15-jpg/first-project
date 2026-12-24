import type { Axis } from "@/lib/profile";
import type { Reason } from "@/lib/scoring";
import type { RoleScore } from "@/lib/scouted";
import type { Verdict } from "@/lib/verdict";

export type CardRating = {
  key: string; label: string; now: number; low: number; high: number; future: number | null; total: number; pct: number | null; futurePct: number | null; coverage: number;
  verdict: Verdict; starter: string | null; starterUid: number | null; goals: number; reasons: Reason[]; missing: string | null;
  radar: { him: Axis[]; mine: Axis[] | null };
};
export type CardData = {
  id: string; uid: number | null; name: string; age: number | null; club: string | null; positions: string;
  caStars: number | null; paStars: number | null; shortlist: boolean; note: string; price: string | null; amount: number | null;
  /** per week */ wage: string | null; wageAmount: number | null; contractEnd: string | null; seen: string; inPlan: boolean;
  /** elke rol van je tactiek, ook waar hij volgens het rapport niet speelt */ every: RoleScore[];
  ratings: CardRating[]; facts: [string, string][]; scoutNote: string | null;
  /** waarom hij geen score heeft, voor als er geen beoordelingen zijn */
  unrated: string;
};
/** Een rol uit je tactiek met de basisspeler die een aankoop zou vervangen. */
export type RoleSpot = {
  key: string; label: string; title: string;
  /** wat op deze rol het meest oplevert, met het gemiddelde van de basisspelers in je competitie */ seek: { label: string; norm: number }[];
  starter: { uid: number; name: string; now: number | null; pct: number | null; wage: number | null; value: number | null; onLoan: boolean } | null;
};
export type Budget = { budget: number | null; room: number | null };
export type PlanIds = { out: number[]; in: string[] };
/** Een speler op één rol: wat lijst, kaart en bord tonen. */
export type Fit = { c: CardData; r: CardRating };

export const TONE = { goed: "var(--good)", neutraal: "var(--text-secondary)", slecht: "var(--critical)" };
/** "Micky van de Ven" -> "van de Ven" */
export const last = (name: string) => name.split(" ").slice(1).join(" ") || name;
export const month = (iso: string | null) => (iso ? iso.slice(0, 7).split("-").reverse().join("-") : "–");
