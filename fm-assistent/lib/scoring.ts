// Rekenregels voor spelersscores. Bron: de skill fm27-adviseur (community-tests FM-Arena,
// patch 27.1.0) en het Leicester-dossier: kies op fysiek en positiekennis, niet op CA of rol-fit.
//
// Positiescore (1-20) = gewogen gemiddelde van de testattributen voor die positie.
// Impact = scoreverschil x som van de gewichten, uitgedrukt in doelsaldo per seizoen voor één
// speler. Dat is een grove schatting op basis van community-tests.

export type Group = "GK" | "CB" | "FB" | "DM" | "CM" | "W" | "AMC" | "ST";
export const GROUPS: Group[] = ["GK", "CB", "FB", "DM", "CM", "W", "AMC", "ST"];

export const GROUP_LABEL: Record<Group, string> = {
  GK: "Keeper",
  CB: "Centrale verdediger",
  FB: "Back / wingback",
  DM: "Verdedigende middenvelder",
  CM: "Centrale middenvelder",
  W: "Vleugelspeler",
  AMC: "Aanvallende middenvelder",
  ST: "Spits",
};

// Ongeveer 0,6 punt per doelpunt doelsaldo over een seizoen (Premier League-verband).
const PTS_PER_GD = 0.6;

// caiograco: xPts per wedstrijd per attribuutpunt voor de hele selectie. Per speler (/11) en per
// seizoen (x38) omgerekend naar punten, daarna naar doelsaldo. Het zwakst onderbouwde deel.
const SQUAD_XPTS: Record<string, number> = {
  acceleration: 0.068, pace: 0.062, jumping_reach: 0.035, stamina: 0.034, anticipation: 0.024,
  work_rate: 0.022, concentration: 0.021, balance: 0.017, dribbling: 0.017,
};
const perPlayerGd = (w: Record<string, number>) =>
  Object.fromEntries(Object.entries(w).map(([k, v]) => [k, (v * 38) / 11 / PTS_PER_GD]));
const ptsToGd = (w: Record<string, number>) =>
  Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / PTS_PER_GD]));

// Doelsaldo per seizoen per +1 op dat attribuut bij één speler.
export const WEIGHTS: Record<Group, Record<string, number>> = {
  // Purity, punten per seizoen -> doelsaldo
  GK: ptsToGd({ agility: 0.5, reflexes: 0.45, aerial_reach: 0.19, concentration: 0.13 }),
  CB: { jumping_reach: 0.35, acceleration: 0.34, pace: 0.23, stamina: 0.14, anticipation: 0.14 },
  FB: { pace: 0.4, acceleration: 0.33, stamina: 0.28, strength: 0.15, anticipation: 0.15 },
  DM: perPlayerGd(SQUAD_XPTS),
  CM: perPlayerGd(SQUAD_XPTS),
  W: { pace: 0.39, acceleration: 0.3, strength: 0.26, stamina: 0.2, anticipation: 0.15, dribbling: 0.14 },
  AMC: { pace: 0.39, acceleration: 0.3, strength: 0.26, stamina: 0.2, anticipation: 0.15, dribbling: 0.14 },
  ST: { pace: 0.9, jumping_reach: 0.73, acceleration: 0.7, anticipation: 0.37, stamina: 0.34, finishing: 0.27 },
};

export const ATTR_LABEL: Record<string, string> = {
  pace: "Pace", acceleration: "Acceleration", stamina: "Stamina", strength: "Strength",
  anticipation: "Anticipation", jumping_reach: "Jumping Reach", finishing: "Finishing",
  dribbling: "Dribbling", agility: "Agility", reflexes: "Reflexes", aerial_reach: "Aerial Reach",
  concentration: "Concentration", work_rate: "Work Rate", balance: "Balance",
};

export function impactWeight(g: Group): number {
  return Object.values(WEIGHTS[g]).reduce((a, b) => a + b, 0);
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Positiescore 1-20, of null als een testattribuut ontbreekt. */
export function groupScore(attrs: Record<string, number> | null | undefined, g: Group): number | null {
  if (!attrs) return null;
  let sum = 0;
  let wsum = 0;
  for (const [k, w] of Object.entries(WEIGHTS[g])) {
    const v = attrs[k];
    if (typeof v !== "number") return null;
    sum += w * v;
    wsum += w;
  }
  return round2(sum / wsum);
}

export type Scouted = number | { min: number; max: number };

/** Score uit een scoutingrapport: attributen kunnen een bereik zijn of ontbreken. */
export function rangeScore(
  attrs: Record<string, Scouted | null | undefined>,
  g: Group,
): { low: number; mid: number; high: number; coverage: number } | null {
  let lo = 0, hi = 0, wsum = 0, total = 0;
  for (const [k, w] of Object.entries(WEIGHTS[g])) {
    total += w;
    const v = attrs[k];
    if (v == null) continue;
    const [a, b] = typeof v === "number" ? [v, v] : [v.min, v.max];
    lo += w * a;
    hi += w * b;
    wsum += w;
  }
  const coverage = wsum / total;
  if (coverage < 0.6) return null; // te weinig bekend om iets te zeggen
  return { low: round2(lo / wsum), mid: round2((lo + hi) / 2 / wsum), high: round2(hi / wsum), coverage: round2(coverage) };
}

// ---------------------------------------------------------------- posities en opstellingen

// MWBL/MWBR: wingslot zoals in Trinity, met bal op M(L/R) en zonder bal als back. Vraagt beide.
export type Slot = "GK" | "DL" | "DC" | "DR" | "WBL" | "WBR" | "MWBL" | "MWBR" | "DM" | "MC" | "ML" | "MR" | "AML" | "AMC" | "AMR" | "ST";

export const SLOT_GROUP: Record<Slot, Group> = {
  GK: "GK", DC: "CB", DL: "FB", DR: "FB", WBL: "FB", WBR: "FB", MWBL: "FB", MWBR: "FB", DM: "DM", MC: "CM",
  ML: "W", MR: "W", AML: "W", AMR: "W", AMC: "AMC", ST: "ST",
};

// Welke positiekennis (fmsave-sleutels) telt voor een plek; de hoogste wint.
const SLOT_KEYS: Record<Exclude<Slot, "MWBL" | "MWBR">, string[]> = {
  GK: ["gk"], DC: ["dc"], DL: ["dl", "wbl"], DR: ["dr", "wbr"], WBL: ["wbl", "dl"], WBR: ["wbr", "dr"],
  DM: ["dm"], MC: ["mc"], ML: ["ml", "aml"], MR: ["mr", "amr"], AML: ["aml", "ml"], AMR: ["amr", "mr"],
  AMC: ["amc"], ST: ["stc"],
};

export const FORMATIONS: Record<string, Slot[]> = {
  "4-2-3-1": ["GK", "DR", "DC", "DC", "DL", "DM", "DM", "AMR", "AMC", "AML", "ST"],
  "4-3-3": ["GK", "DR", "DC", "DC", "DL", "DM", "MC", "MC", "AMR", "AML", "ST"],
  "4-4-2": ["GK", "DR", "DC", "DC", "DL", "MR", "MC", "MC", "ML", "ST", "ST"],
  "3-2-2-1-2": ["GK", "DC", "DC", "DC", "WBR", "WBL", "DM", "DM", "AMC", "ST", "ST"],
  "3-4-3": ["GK", "DC", "DC", "DC", "WBR", "MC", "MC", "WBL", "AMR", "AML", "ST"],
  // Trinity 3133: 3-1-3-3 met bal, 5-2-3 zonder bal
  "3-1-3-3 Trinity": ["GK", "DC", "DC", "DC", "DM", "MWBR", "MC", "MWBL", "ST", "ST", "ST"],
};

export const SLOT_LABEL: Record<Slot, string> = {
  GK: "GK", DL: "DL", DC: "DC", DR: "DR", WBL: "WBL", WBR: "WBR", MWBL: "M/WB L", MWBR: "M/WB R",
  DM: "DM", MC: "MC", ML: "ML", MR: "MR", AML: "AML", AMC: "AMC", AMR: "AMR", ST: "ST",
};
export const DEFAULT_FORMATION = "4-2-3-1";

export const MIN_FAMILIARITY = 15;

export function slotFamiliarity(positions: Record<string, number> | null | undefined, slot: Slot): number {
  if (!positions) return 0;
  const best = (keys: string[]) => Math.max(...keys.map((k) => positions[k] ?? 0));
  // Wingslot: telt alleen zo goed als de zwakste van de twee posities.
  if (slot === "MWBR") return Math.min(best(["mr"]), best(["dr", "wbr"]));
  if (slot === "MWBL") return Math.min(best(["ml"]), best(["dl", "wbl"]));
  return best(SLOT_KEYS[slot]);
}

/** Kennis die telt om in de beste elf te mogen staan. Voor een wingslot is dat de back-kant: AI-clubs
 *  spelen geen Trinity, en ook bij jou is gebrek aan M-kennis een waarschuwing, geen uitsluiting. */
export function eligibleFamiliarity(positions: Record<string, number> | null | undefined, slot: Slot): number {
  if (slot === "MWBR") return slotFamiliarity(positions, "DR");
  if (slot === "MWBL") return slotFamiliarity(positions, "DL");
  return slotFamiliarity(positions, slot);
}

// Welke natuurlijke posities (codes uit een scoutingrapport) bij een slot passen. Voor een wingslot
// telt de back-kant, net als in de beste elf.
const SLOT_CODES: Record<Slot, string[]> = {
  GK: ["GK"], DC: ["DC"], DL: ["DL", "WBL"], DR: ["DR", "WBR"], WBL: ["WBL", "DL"], WBR: ["WBR", "DR"],
  MWBL: ["DL", "WBL"], MWBR: ["DR", "WBR"], DM: ["DM"], MC: ["MC"], ML: ["ML", "AML"], MR: ["MR", "AMR"],
  AML: ["AML", "ML"], AMR: ["AMR", "MR"], AMC: ["AMC"], ST: ["ST", "STC"],
};

/** Speelt een gescoute speler van nature op dit slot? "onbekend" als het rapport geen posities noemt. */
export function codesFitSlot(codes: string[], slot: Slot): "ja" | "nee" | "onbekend" {
  if (!codes.length) return "onbekend";
  const up = codes.map((c) => c.toUpperCase());
  return SLOT_CODES[slot].some((c) => up.includes(c)) ? "ja" : "nee";
}

/** Waarschuwing als een speler op een wingslot de middenveldkant mist (onder 15). */
export function wingWarning(positions: Record<string, number> | null | undefined, slot: Slot): string | null {
  if (slot !== "MWBR" && slot !== "MWBL") return null;
  const key = slot === "MWBR" ? "mr" : "ml";
  const v = positions?.[key] ?? 0;
  return v >= MIN_FAMILIARITY ? null : `${key.toUpperCase()} ${v}`;
}

const CODE_GROUP: Record<string, Group> = {
  GK: "GK", DC: "CB", DL: "FB", DR: "FB", WBL: "FB", WBR: "FB", DM: "DM", MC: "CM",
  ML: "W", MR: "W", AML: "W", AMR: "W", AMC: "AMC", ST: "ST", STC: "ST",
};

/** Natuurlijke posities (zoals "DL", "AMR", "STC") naar groepen, in volgorde, zonder dubbelen. */
export function groupsForPositions(codes: string[]): Group[] {
  const out: Group[] = [];
  for (const c of codes) {
    const g = CODE_GROUP[c.toUpperCase()];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

// ---------------------------------------------------------------- beste elf

export type Candidate = {
  uid: number;
  attributes: Record<string, number> | null;
  positions: Record<string, number> | null;
};

export type XiSlot<P extends Candidate = Candidate> = {
  slot: Slot;
  group: Group;
  player: P | null;
  score: number | null;
  /** score x impactgewicht: bijdrage in doelsaldo-eenheden */
  value: number;
};

/** Beste opstelling: maximaliseert de totale impact; alleen spelers met positiekennis 15+. */
export function bestEleven<P extends Candidate>(players: P[], slots: Slot[]): XiSlot<P>[] {
  const n = slots.length;
  const m = players.length + n; // n extra "leeg"-kolommen
  const BIG = 1e6;
  const cost: number[][] = slots.map((slot) => {
    const g = SLOT_GROUP[slot];
    const row = players.map((p) => {
      if (eligibleFamiliarity(p.positions, slot) < MIN_FAMILIARITY) return BIG;
      const s = groupScore(p.attributes, g);
      return s == null ? BIG : -s * impactWeight(g);
    });
    for (let j = 0; j < n; j++) row.push(0);
    return row;
  });
  const assign = hungarian(cost, n, m);
  return slots.map((slot, i) => {
    const g = SLOT_GROUP[slot];
    const j = assign[i];
    const p = j < players.length && cost[i][j] < BIG ? players[j] : null;
    const score = p ? groupScore(p.attributes, g) : null;
    return { slot, group: g, player: p, score, value: score != null ? score * impactWeight(g) : 0 };
  });
}

/** Hongaarse methode (minimale kosten), n rijen <= m kolommen. Geeft per rij de kolom. */
function hungarian(a: number[][], n: number, m: number): number[] {
  const INF = Number.POSITIVE_INFINITY;
  const u = new Array(n + 1).fill(0);
  const v = new Array(m + 1).fill(0);
  const p = new Array(m + 1).fill(0);
  const way = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(m + 1).fill(INF);
    const used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = a[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const res = new Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}

// ---------------------------------------------------------------- statistiek

/** Percentiel (0-100) van x binnen values: aandeel dat lager is, gelijken half. */
export function percentile(x: number, values: number[]): number {
  if (!values.length) return 50;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < x) below++;
    else if (v === x) equal++;
  }
  return Math.round(((below + equal / 2) / values.length) * 100);
}

export function quantile(values: number[], q: number): number {
  if (!values.length) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
