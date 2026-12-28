// Rekenregels voor spelersscores. Alles hier komt uit tests met de echte FM27-match engine; de
// bronnen en keuzes staan in docs/scoring.md.
//
// Score (1-20) = hoe goed iemand is op een positie of rol, gewogen naar wat wedstrijden wint.
// Impact = scoreverschil x impactWeight: doelsaldo per seizoen voor één speler. Grove schatting.

import { ROLE_EFFECTS, type RoleEffect } from "./role-tests.ts";

export type Group = "GK" | "CB" | "FB" | "DM" | "DM/CB" | "CM" | "W" | "AMC" | "ST";
/** Groepen die bij een positie van een speler horen; DM/CB hoort bij een plek in de tactiek en staat er dus niet tussen. */
export const GROUPS: Group[] = ["GK", "CB", "FB", "DM", "CM", "W", "AMC", "ST"];

export const GROUP_LABEL: Record<Group, string> = {
  GK: "Keeper",
  CB: "Centrale verdediger",
  FB: "Back / wingback",
  DM: "Verdedigende middenvelder",
  "DM/CB": "Verdedigende middenvelder die als centrale verdediger verdedigt",
  CM: "Centrale middenvelder",
  W: "Vleugelspeler",
  AMC: "Aanvallende middenvelder",
  ST: "Spits",
};

// Doelsaldo per seizoen per +1 op dat attribuut bij één speler: het gemiddelde van de twee
// onafhankelijke positietests op FM-Arena (Purity, 200.000 wedstrijden; caiograco studie 13b, 84.000).
// Attributen zonder aangetoond effect (Passing, Technique, Tackling, Marking, Crossing ...) ontbreken bewust.
const WORK_RATE = 0.13; // caiograco, hele selectie; telt alleen onder 9 (zie CURVES)
const AM = {
  pace: 0.33, acceleration: 0.27, strength: 0.2, stamina: 0.18, anticipation: 0.13, dribbling: 0.13,
  jumping_reach: 0.13, finishing: 0.1, concentration: 0.07, balance: 0.06, work_rate: WORK_RATE,
};
const DM = {
  acceleration: 0.25, pace: 0.19, stamina: 0.15, strength: 0.12, jumping_reach: 0.09, concentration: 0.07,
  anticipation: 0.06, dribbling: 0.06, balance: 0.04, work_rate: WORK_RATE,
};
// Niet apart getest: het midden tussen DM en AM, net als Meta Scout op FM-Arena.
const CM = Object.fromEntries(
  Object.entries(AM).map(([k, v]) => [k, Math.round((v + ((DM as Record<string, number>)[k] ?? 0)) * 50) / 100]),
);

const CB = {
  jumping_reach: 0.4, acceleration: 0.38, pace: 0.27, stamina: 0.17, balance: 0.16, anticipation: 0.15,
  strength: 0.12, concentration: 0.11, work_rate: WORK_RATE,
};
// DM met bal, middelste CB zonder bal. Niet getest: ook hier het midden tussen de twee.
const DM_CB = Object.fromEntries(
  [...new Set([...Object.keys(DM), ...Object.keys(CB)])].map((k) => [k, Math.round((((DM as Record<string, number>)[k] ?? 0) + ((CB as Record<string, number>)[k] ?? 0)) * 50) / 100]),
);

export const WEIGHTS: Record<Group, Record<string, number>> = {
  GK: { agility: 0.8, reflexes: 0.68, aerial_reach: 0.24, concentration: 0.13, acceleration: 0.13, handling: 0.09 },
  CB,
  FB: {
    pace: 0.38, acceleration: 0.31, stamina: 0.27, anticipation: 0.15, dribbling: 0.14, strength: 0.12,
    concentration: 0.12, jumping_reach: 0.11, balance: 0.09, work_rate: WORK_RATE,
  },
  DM,
  "DM/CB": DM_CB,
  CM,
  W: AM,
  AMC: AM,
  ST: {
    pace: 0.68, acceleration: 0.6, jumping_reach: 0.54, stamina: 0.25, anticipation: 0.25, finishing: 0.24,
    balance: 0.23, strength: 0.19, concentration: 0.17, dribbling: 0.1, work_rate: WORK_RATE,
  },
};

export const ATTR_LABEL: Record<string, string> = {
  pace: "Pace", acceleration: "Acceleration", stamina: "Stamina", strength: "Strength",
  anticipation: "Anticipation", jumping_reach: "Jumping Reach", finishing: "Finishing",
  dribbling: "Dribbling", agility: "Agility", reflexes: "Reflexes", aerial_reach: "Aerial Reach",
  concentration: "Concentration", work_rate: "Work Rate", balance: "Balance", handling: "Handling",
};

// ---------------------------------------------------------------- drempels

// Een punt erbij is niet overal evenveel waard (caiograco, studie 12). Per attribuut: de waarde van een
// punt tot een grens en daarboven, zo geschaald dat het gemiddelde tussen 8 en 18 precies 1 is.
const CURVES: Record<string, { upTo: number; below: number; above: number }> = {
  pace: { upTo: 13, below: 1.32, above: 0.68 },
  acceleration: { upTo: 11, below: 1.39, above: 0.83 },
  jumping_reach: { upTo: 9, below: 0.43, above: 1.06 },
  stamina: { upTo: 4, below: 3.5, above: 1 },
  work_rate: { upTo: 9, below: 1, above: 0 },
};

/** Effectieve waarde van een attribuut: hoeveel "gemiddelde punten" boven 1 het oplevert. */
export function effective(attr: string, v: number): number {
  const c = CURVES[attr];
  if (!c) return v - 1;
  return (Math.min(v, c.upTo) - 1) * c.below + Math.max(0, v - c.upTo) * c.above;
}

// ---------------------------------------------------------------- rollen

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const weightCache = new Map<string, Record<string, number>>();

/**
 * Gewichten voor een rol binnen een positie. De roltest (DeliciousFM, 781.200 wedstrijden) zegt per rol
 * hoeveel vier of vijf attributen opleveren. We verschuiven het positiegewicht richting die uitslag: half
 * bij een hertest met 6.048 wedstrijden, een kwart bij 1.008 (daar zit veel ruis in), nooit meer dan 30%.
 * Een rol die niet getest is krijgt gewoon de positiegewichten.
 */
export function roleWeights(g: Group, role?: string | null): Record<string, number> {
  const tests = ROLE_EFFECTS[g];
  const own = role ? tests?.[role] : undefined;
  if (!tests || !own) return WEIGHTS[g];
  const key = `${g}|${role}`;
  const hit = weightCache.get(key);
  if (hit) return hit;
  const out = { ...WEIGHTS[g] };
  for (const [attr, effect] of Object.entries(own) as [string, RoleEffect][]) {
    if (out[attr] == null) continue;
    const all = Object.values(tests).map((t) => t[attr]?.points).filter((x): x is number => x != null);
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    const shift = (effect.points - mean) / Math.max(mean, 3); // kleine gemiddelden niet opblazen
    out[attr] *= clamp(1 + shift * (effect.retested ? 0.5 : 0.25), 0.7, 1.3);
  }
  weightCache.set(key, out);
  return out;
}

export const isRoleTested = (g: Group, role?: string | null) => !!role && !!ROLE_EFFECTS[g]?.[role];

const span = (w: Record<string, number>) => Object.entries(w).reduce((s, [k, x]) => s + x * effective(k, 20), 0);

/** Doelsaldo per seizoen per punt score. */
export function impactWeight(g: Group, role?: string | null): number {
  return span(roleWeights(g, role)) / 19;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Score 1-20, of null als een testattribuut ontbreekt. Alles op 1 geeft 1, alles op 20 geeft 20. */
export function groupScore(attrs: Record<string, number> | null | undefined, g: Group, role?: string | null): number | null {
  if (!attrs) return null;
  const w = roleWeights(g, role);
  let sum = 0;
  for (const [k, x] of Object.entries(w)) {
    const v = attrs[k];
    if (typeof v !== "number") return null;
    sum += x * effective(k, v);
  }
  return round2(1 + (19 * sum) / span(w));
}

export type Scouted = number | { min: number; max: number };

/** Score uit een scoutingrapport: attributen kunnen een bereik zijn of ontbreken. */
export function rangeScore(
  attrs: Record<string, Scouted | null | undefined>,
  g: Group,
  role?: string | null,
): { low: number; mid: number; high: number; coverage: number } | null {
  const w = roleWeights(g, role);
  let lo = 0, mid = 0, hi = 0, known = 0;
  const total = span(w);
  for (const [k, x] of Object.entries(w)) {
    const v = attrs[k];
    if (v == null) continue;
    const [a, b] = typeof v === "number" ? [v, v] : [v.min, v.max];
    lo += x * effective(k, a);
    mid += x * effective(k, (a + b) / 2);
    hi += x * effective(k, b);
    known += x * effective(k, 20);
  }
  const coverage = known / total;
  if (coverage < 0.6) return null; // te weinig bekend om iets te zeggen
  const s = (x: number) => round2(1 + (19 * x) / known);
  return { low: s(lo), mid: s(mid), high: s(hi), coverage: round2(coverage) };
}

export type Reason = { key: string; value: number; norm: number; goals: number };

/**
 * Waarom een score hoog of laag is: per attribuut het verschil met de norm (de gemiddelde basisspeler op die
 * positie), in doelsaldo per seizoen. Grootste verschil eerst.
 */
export function explain(
  attrs: Record<string, Scouted | null | undefined> | null | undefined,
  norm: Record<string, number>,
  g: Group,
  role?: string | null,
): Reason[] {
  return Object.entries(roleWeights(g, role))
    .flatMap(([key, w]) => {
      const raw = attrs?.[key];
      if (raw == null || norm[key] == null) return [];
      const value = typeof raw === "number" ? raw : (raw.min + raw.max) / 2;
      return [{ key, value, norm: norm[key], goals: round2(w * (effective(key, value) - effective(key, norm[key]))) }];
    })
    .sort((a, b) => Math.abs(b.goals) - Math.abs(a.goals));
}

// ---------------------------------------------------------------- posities en opstellingen

// MWBL/MWBR: wingslot, met bal op M(L/R) en zonder bal als back. Vraagt beide.
// DMCB: met bal op DM, zonder bal tussen de centrale verdedigers. Vraagt ook beide.
export type Slot = "GK" | "DL" | "DC" | "DR" | "WBL" | "WBR" | "MWBL" | "MWBR" | "DM" | "DMCB" | "MC" | "ML" | "MR" | "AML" | "AMC" | "AMR" | "ST";

export const SLOT_GROUP: Record<Slot, Group> = {
  GK: "GK", DC: "CB", DL: "FB", DR: "FB", WBL: "FB", WBR: "FB", MWBL: "FB", MWBR: "FB", DM: "DM", DMCB: "DM/CB", MC: "CM",
  ML: "W", MR: "W", AML: "W", AMR: "W", AMC: "AMC", ST: "ST",
};

// Welke positiekennis (fmsave-sleutels) telt voor een plek; de hoogste wint.
const SLOT_KEYS: Record<Exclude<Slot, "MWBL" | "MWBR">, string[]> = {
  GK: ["gk"], DC: ["dc"], DL: ["dl", "wbl"], DR: ["dr", "wbr"], WBL: ["wbl", "dl"], WBR: ["wbr", "dr"],
  DM: ["dm"], DMCB: ["dm"], MC: ["mc"], ML: ["ml", "aml"], MR: ["mr", "amr"], AML: ["aml", "ml"], AMR: ["amr", "mr"],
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
  DM: "DM", DMCB: "DM/CB", MC: "MC", ML: "ML", MR: "MR", AML: "AML", AMC: "AMC", AMR: "AMR", ST: "ST",
};
export const DEFAULT_FORMATION = "4-2-3-1";

/** Vanaf hier mag iemand op een plek staan. Wat ontbreekt kost punten (knowledgeCost). */
export const MIN_FAMILIARITY = 12;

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
  MWBL: ["DL", "WBL"], MWBR: ["DR", "WBR"], DM: ["DM"], DMCB: ["DM"], MC: ["MC"], ML: ["ML", "AML"], MR: ["MR", "AMR"],
  AML: ["AML", "ML"], AMR: ["AMR", "MR"], AMC: ["AMC"], ST: ["ST", "STC"],
};

const LINE: Record<string, Record<string, string>> = {
  D: { L: "DL", R: "DR", C: "DC" }, WB: { L: "WBL", R: "WBR" }, DM: { "": "DM", C: "DM" },
  M: { L: "ML", R: "MR", C: "MC" }, AM: { L: "AML", R: "AMR", C: "AMC" }, ST: { "": "ST", C: "ST" }, GK: { "": "GK" },
};

/** Posities zoals FM ze schrijft ("M/AM (C)", "D/WB (RL), ST (C)") naar codes. De AI mist bij een schuine streep soms de helft. */
export function codesFromText(text: string | null | undefined): string[] {
  const out = new Set<string>();
  for (const [, lines, sides] of (text ?? "").matchAll(/\b((?:GK|WB|DM|AM|ST|D|M)(?:\s*\/\s*(?:GK|WB|DM|AM|ST|D|M))*)\b(?:\s*\(([RLC]+)\))?/g))
    for (const line of lines.split("/"))
      for (const side of sides ? [...sides] : [""]) {
        const code = LINE[line.trim()][side] ?? LINE[line.trim()][""];
        if (code) out.add(code);
      }
  return [...out];
}

/** Speelt een gescoute speler van nature op dit slot? "onbekend" als het rapport geen posities noemt. */
export function codesFitSlot(codes: string[], slot: Slot): "ja" | "nee" | "onbekend" {
  if (!codes.length) return "onbekend";
  const up = codes.map((c) => c.toUpperCase());
  if (!SLOT_CODES[slot].some((c) => up.includes(c))) return "nee";
  // Een wingplek ligt een linie hoger: een pure D (R), zoals een centrale verdediger die ook rechtsachter kan, speelt daar niet.
  if (slot === "MWBL" || slot === "MWBR") {
    const side = slot === "MWBL" ? "L" : "R";
    return up.includes(`WB${side}`) || up.includes(`M${side}`) ? "ja" : "nee";
  }
  return "ja";
}

/** Posities van een gescoute speler. De tekst uit FM gaat voor: de AI verzint bij het omzetten soms een kant. Is de tekst afgekapt ("DM, ..."), dan tellen beide, plus zijn natuurlijke posities uit de save. */
export function scoutCodes(text: string | null | undefined, read: string[], natural: string[] = []): string[] {
  const own = codesFromText(text);
  return !own.length || /…|\.\.\./.test(text ?? "") ? [...new Set([...read, ...own, ...natural.map((c) => (c === "STC" ? "ST" : c))])] : own;
}

/** Waarschuwing als een speler op een wingslot de middenveldkant mist. */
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

// ---------------------------------------------------------------- positiekennis

// Wat te weinig positiekennis kost, in doelsaldo per seizoen op kennis 10 (caiograco, 20.000 opstellingen met vaste elf):
// spitsen het meest, dan aanvallende middenvelders, achterin weinig. Vanaf 16 meet hij niets, onder 10 wordt het voor
// veldspelers niet erger. HarvestGreen vindt dezelfde volgorde, maar ziet voorin ook op 16 nog verlies: daar begint
// de aftrek daarom al onder 18. Een keeper op 10 laat 0,42 goal per wedstrijd meer door.
const AT_TEN: Record<Group, number> = { GK: 16, CB: 1.7, FB: 1.7, DM: 1.7, "DM/CB": 1.7, CM: 1.7, W: 2.5, AMC: 2.5, ST: 2.9 };
const FRONT = new Set<Group>(["W", "AMC", "ST"]);

function knowledgeCost(familiarity: number, g: Group): number {
  const from = FRONT.has(g) ? 18 : 16;
  const missing = Math.max(0, from - Math.max(familiarity, g === "GK" ? 5 : 10));
  return (missing / (from - 10)) * AT_TEN[g];
}

/** Hoeveel scorepunten een speler verliest doordat hij de positie niet volledig kent. */
export function knowledgePenalty(familiarity: number, g: Group, role?: string | null): number {
  return round2(knowledgeCost(familiarity, g) / impactWeight(g, role));
}

/** Score op een plek: attributen voor die rol, min de aftrek voor positiekennis. */
export function spotScore(p: Pick<Candidate, "attributes" | "positions">, spot: Spot): number | null {
  const s = groupScore(p.attributes, spot.group, spot.role);
  if (s == null) return null;
  return round2(Math.max(1, s - knowledgePenalty(eligibleFamiliarity(p.positions, spot.slot), spot.group, spot.role)));
}

/** De tweede positie die je op een plek met twee gezichten moet kennen, naast de positie die bepaalt of je er mag staan. */
export const SECOND_POSITION: Partial<Record<Slot, string>> = { MWBL: "ML", MWBR: "MR", DMCB: "DC" };

/**
 * Score voor jouw eigen spelers. Op een plek met twee posities (wingplek, of DM die als CB verdedigt) telt de
 * aftrek van beide voor de helft. Voor andere clubs gebruiken we spotScore: die spelen jouw tactiek niet en leren dat dus ook niet.
 */
export function ownScore(p: Pick<Candidate, "attributes" | "positions">, spot: Spot): number | null {
  const second = SECOND_POSITION[spot.slot]?.toLowerCase();
  const s = groupScore(p.attributes, spot.group, spot.role);
  if (!second || s == null) return spotScore(p, spot);
  const cost = [eligibleFamiliarity(p.positions, spot.slot), p.positions?.[second] ?? 0].reduce((t, f) => t + knowledgePenalty(f, spot.group, spot.role), 0) / 2;
  return round2(Math.max(1, s - cost));
}

/** Een nieuwe positie leren gaat tot 19 vlot en daarna steeds trager; na 24 lukt het nauwelijks (HarvestGreen, Troodon). */
export const RETRAIN_MAX_AGE = 24;

/**
 * Wat een speler waard zou zijn op een plek die hij nog niet kent, als hij haar volledig leert: alleen zijn
 * attributen. Null als hij er al mag spelen (dan telt de gewone score), en tussen keeper en veldspeler.
 */
export function retrainScore(p: Pick<Candidate, "attributes" | "positions">, spot: Spot): { score: number; familiarity: number } | null {
  const familiarity = eligibleFamiliarity(p.positions, spot.slot);
  const keeper = (p.positions?.gk ?? 0) >= MIN_FAMILIARITY;
  if (familiarity >= MIN_FAMILIARITY || keeper !== (spot.group === "GK")) return null;
  const score = groupScore(p.attributes, spot.group, spot.role);
  return score == null ? null : { score, familiarity };
}

// ---------------------------------------------------------------- beste elf

/** Een plek in de tactiek: positie, en de rol met bal die de weging bepaalt. */
export type Spot = { slot: Slot; group: Group; role?: string | null };
export const toSpots = (slots: Slot[]): Spot[] => slots.map((slot) => ({ slot, group: SLOT_GROUP[slot] }));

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

/** Zoveel scorepunten beter moet een andere speler zijn voordat hij iemand van zijn plek haalt; minder is ruis. */
const STAY = 0.15;

/**
 * Beste opstelling: maximaliseert de totale impact; alleen spelers met genoeg positiekennis.
 * current: wie nu op welke plek staat (uid -> index), zodat de elf niet om niets door elkaar schuift.
 */
export function bestEleven<P extends Candidate>(
  players: P[],
  spots: Spot[],
  scoreOf: (p: P, spot: Spot) => number | null = spotScore,
  current?: Map<number, number>,
): XiSlot<P>[] {
  const n = spots.length;
  const m = players.length + n; // n extra "leeg"-kolommen
  const BIG = 1e6;
  const scores = spots.map((spot) => players.map((p) =>
    eligibleFamiliarity(p.positions, spot.slot) < MIN_FAMILIARITY ? null : scoreOf(p, spot)));
  const cost = spots.map((spot, i) => [
    ...scores[i].map((s, j) => (s == null ? BIG : -(s + (current?.get(players[j].uid) === i ? STAY : 0)) * impactWeight(spot.group, spot.role))),
    ...new Array(n).fill(0),
  ]);
  const assign = hungarian(cost, n, m);
  return spots.map((spot, i) => {
    const j = assign[i];
    const score = j < players.length ? scores[i][j] : null;
    return {
      slot: spot.slot, group: spot.group, player: score != null ? players[j] : null, score,
      value: score != null ? score * impactWeight(spot.group, spot.role) : 0,
    };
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
