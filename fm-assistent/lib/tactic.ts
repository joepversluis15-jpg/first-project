// Van de tactiek in de save naar plekken waarop je spelers kunt beoordelen.
import { MIN_FAMILIARITY, SLOT_GROUP, eligibleFamiliarity, toSpots, type Group, type Slot, type Spot } from "./scoring.ts";

export type RawSlot = {
  n: number; ip: string | null; ip_side: string; ip_role: string | null;
  oop: string | null; oop_side: string; oop_role: string | null;
};
export type RawTactic = { index: number; name: string; mentality: string | null; slots: RawSlot[] };

/** Zeker = uit de save. Gepubliceerd = van de FM-Arena-pagina. Zelf = door Joep gekozen. Onbekend = rol leeg. */
export type RoleSource = "save" | "gepubliceerd" | "zelf" | "onbekend";

export type Plek = Spot & {
  n: number;
  ip: string; ipSide: string;
  oop: string; oopSide: string;
  role: string | null;
  roleSource: RoleSource;
  oopRole: string | null;
  /** korte naam op het scherm: zoals in het spel, OCB, BCB, DM ... */
  code: string;
  /** met kant erbij als dezelfde rol vaker voorkomt: "OCB links" */
  label: string;
};

export const ROLE_CODE: Record<string, string> = {
  "Ball-Playing Goalkeeper": "BPGK", "No-Nonsense Goalkeeper": "NGK", Goalkeeper: "GK",
  "Centre-Back": "CB", "Ball-Playing Centre-Back": "BCB", "Overlapping Centre-Back": "OCB", "No-Nonsense Centre-Back": "NCB",
  "Advanced Centre-Back": "ACB",
  "Full-Back": "FB", "Wing-Back": "WB", "Advanced Wing-Back": "AWB", "Inside Wing-Back": "IWB", "Inside Full-Back": "IFB",
  "Playmaking Wing-Back": "PWB",
  "Defensive Midfielder": "DM", "Deep-Lying Playmaker": "DLP", "Half Back": "HB", "Box-To-Box Midfielder": "BBM",
  "Box-To-Box Playmaker": "BBP", "Central Midfielder": "CM", "Channel Midfielder": "CHM", "Midfield Playmaker": "MP",
  "Advanced Playmaker": "AP", "Attacking Midfielder": "AM", "Free Role": "FR", "Second Striker": "SS",
  Winger: "W", "Inside Winger": "IW", "Wide Midfielder": "WM", "Inside Forward": "IF", "Wide Forward": "WF", "Wide Playmaker": "WP",
  "Centre Forward": "CFD", "Channel Forward": "CHF", "Deep-Lying Forward": "DLF", "False Nine": "F9", Poacher: "P", "Target Forward": "TF",
};

/** Rollen waaruit je kunt kiezen als de save er een niet prijsgeeft. */
export const ROLE_OPTIONS: Record<string, string[]> = {
  GK: ["Goalkeeper", "Ball-Playing Goalkeeper", "No-Nonsense Goalkeeper"],
  DC: ["Centre-Back", "Ball-Playing Centre-Back", "Overlapping Centre-Back", "Advanced Centre-Back", "No-Nonsense Centre-Back"],
  D: ["Full-Back", "Wing-Back", "Advanced Wing-Back", "Inside Wing-Back", "Inside Full-Back", "Playmaking Wing-Back"],
  DM: ["Defensive Midfielder", "Deep-Lying Playmaker", "Box-To-Box Midfielder", "Half Back", "Box-To-Box Playmaker"],
  MC: ["Central Midfielder", "Channel Midfielder", "Attacking Midfielder", "Midfield Playmaker", "Advanced Playmaker", "Box-To-Box Midfielder"],
  M: ["Winger", "Wide Midfielder", "Inside Winger", "Wide Playmaker"],
  AM: ["Winger", "Inside Winger", "Inside Forward", "Wide Forward", "Wide Playmaker"],
  AMC: ["Attacking Midfielder", "Advanced Playmaker", "Channel Midfielder", "Free Role", "Second Striker"],
  ST: ["Centre Forward", "Channel Forward", "Deep-Lying Forward", "False Nine", "Poacher", "Target Forward"],
};
export function roleOptions(ip: string): string[] {
  if (ROLE_OPTIONS[ip]) return ROLE_OPTIONS[ip];
  return ROLE_OPTIONS[ip.startsWith("AM") ? "AM" : ip.startsWith("M") ? "M" : "D"];
}

// De maker zet de rollen erbij op FM-Arena; fmsave herkent ze niet allemaal in de save.
// https://fm-arena.com/threads/trsh-3133-cwdwb.887/
type Published = { ip: Record<string, string>; oop: Record<string, string> };
// LXS: rollen uit Joeps tactiekscherm, de instructies per rol staan op https://fm-arena.com/threads/lxs-2143-v29-wb-wow.963/
const LXS: Published = {
  ip: { "GK-C": "Goalkeeper", "ML-L": "Winger", "MR-R": "Winger", "MC-L": "Attacking Midfielder", "MC-R": "Attacking Midfielder" },
  oop: { "WBL-L": "Wing-Back", "WBR-R": "Wing-Back", "AML-L": "Wide Outlet Winger", "AMR-R": "Wide Outlet Winger" },
};
const PUBLISHED: Record<string, Published> = {
  "LXS 2143 v29 WB WOW": LXS,
  "LXS 2143 v29.61 WB WOW": LXS,
  "TRSH 3133 CWDWB": {
    ip: { "DC-L": "Overlapping Centre-Back", "DC-R": "Overlapping Centre-Back", "ML-L": "Winger", "MR-R": "Winger", "MC-C": "Channel Midfielder" },
    oop: {
      "DC-L": "Covering Wide Centre-Back", "DC-R": "Covering Wide Centre-Back", "WBL-L": "Wing-Back", "WBR-R": "Wing-Back",
      "AML-L": "Attacking Midfielder", "AMR-R": "Attacking Midfielder", "AMC-C": "Central Outlet Attacking Midfielder",
    },
  },
};

const BACKS = new Set(["DL", "DR", "WBL", "WBR"]);
const SLOTS = new Set(Object.keys(SLOT_GROUP));

/** De positie die telt voor de beoordeling. Breed met bal en back zonder bal is een wingslot; DM met bal en DC zonder bal is er ook een met twee posities. */
function slotFor(ip: string, oop: string): Slot {
  const wide = /^A?M[LR]$/.test(ip);
  if (wide && BACKS.has(oop)) return ip.endsWith("L") ? "MWBL" : "MWBR";
  if (ip === "DM" && oop === "DC") return "DMCB";
  return (SLOTS.has(ip) ? ip : "MC") as Slot;
}

const SIDE_NAME: Record<string, string> = { L: "links", C: "midden", R: "rechts" };

/** roles: eigen keuzes, sleutel = nummer van de plek. */
export function plekken(t: RawTactic, roles: Record<string, string> = {}): Plek[] {
  const pub = PUBLISHED[t.name];
  const out = t.slots.map((s): Plek => {
    const ip = s.ip ?? "MC";
    const oop = s.oop ?? ip;
    const slot = slotFor(ip, oop);
    const published = pub?.ip[`${ip}-${s.ip_side}`];
    const own = roles[s.n];
    const role = own ?? s.ip_role ?? published ?? null;
    const roleSource: RoleSource = own ? "zelf" : s.ip_role ? "save" : published ? "gepubliceerd" : "onbekend";
    return {
      n: s.n, slot, group: SLOT_GROUP[slot], ip, ipSide: s.ip_side, oop, oopSide: s.oop_side, role, roleSource,
      oopRole: s.oop_role ?? pub?.oop[`${oop}-${s.oop_side}`] ?? null,
      code: role ? ROLE_CODE[role] ?? role : ip, label: "",
    };
  });
  for (const p of out) {
    const twins = out.filter((q) => q.code === p.code).length;
    p.label = twins > 1 ? `${p.code} ${SIDE_NAME[p.ipSide]}` : p.code;
  }
  return out;
}

/** Zonder tactiek in de save: een gewone formatie, zodat de site blijft werken. */
export function fallbackPlekken(slots: Slot[]): Plek[] {
  return toSpots(slots).map((s, n) => ({
    ...s, n, ip: s.slot, ipSide: "C", oop: s.slot, oopSide: "C", role: null, roleSource: "onbekend" as const, oopRole: null,
    code: s.slot, label: s.slot,
  }));
}

type Positions = Record<string, number> | null;
export type Selected = { slot: number; uid: number; sub: boolean };

/**
 * De save zegt niet welke tactiek actief is. De opstelling verraadt het: bij de goede tactiek staan de
 * spelers op posities die ze kennen. Bij gelijke stand (twee versies van dezelfde tactiek) wint je eigen keuze.
 */
export function activeTactic(tactics: RawTactic[], selection: Selected[], positions: Map<number, Positions>, chosen?: string): RawTactic | null {
  let best: { t: RawTactic; fit: number } | null = null;
  for (const t of tactics) {
    const list = plekken(t);
    const fit = selection.filter((s) => !s.sub).reduce((sum, s) => {
      const plek = list.find((p) => p.n === s.slot);
      return sum + (plek ? eligibleFamiliarity(positions.get(s.uid), plek.slot) : 0);
    }, 0);
    if (!best || fit > best.fit || (fit === best.fit && t.name === chosen)) best = { t, fit };
  }
  return best?.t ?? null;
}

/** Eén regel per verschillende rol: dezelfde beoordeling hoeft maar één keer op het scherm. */
export type RoleKey = { key: string; label: string; role: string | null; group: Group; plekken: Plek[] };
export function distinctRoles(list: Plek[]): RoleKey[] {
  const out: RoleKey[] = [];
  for (const p of list) {
    // Links en rechts op de flank vragen een andere positie; een OCB links en rechts niet.
    const key = `${p.slot}-${p.code}`;
    const hit = out.find((r) => r.key === key);
    if (hit) hit.plekken.push(p);
    else out.push({ key, label: /[LR]$/.test(p.slot) ? p.label : p.code, role: p.role, group: p.group, plekken: [p] });
  }
  return out;
}

// Zoals je ze zelf noemt, en op volgorde van achter naar voren. Een wingplek telt als back.
const POS_NAME: Record<string, string> = {
  GK: "GK", DC: "CB", DL: "LB", WBL: "LWB", MWBL: "LWB", DR: "RB", WBR: "RWB", MWBR: "RWB", DM: "DM", DMCB: "DM", MC: "CM",
  ML: "LM", MR: "RM", AMC: "AM", AML: "LW", AMR: "RW", ST: "ST", STC: "ST",
};
export const posName = (code: string) => POS_NAME[code] ?? code;

/** Naam per rol als gewone positie ("CM"), van achter naar voren. Staan er twee rollen op dezelfde positie, dan met rolcode: "CB OCB". */
export function positionNames(roles: Pick<RoleKey, "key" | "plekken">[]): Map<string, string> {
  const at = (r: (typeof roles)[number]) => Object.keys(POS_NAME).indexOf(r.plekken[0].slot);
  const name = (r: (typeof roles)[number]) => posName(r.plekken[0].slot);
  return new Map([...roles].sort((a, b) => at(a) - at(b))
    .map((r) => [r.key, roles.some((q) => q !== r && name(q) === name(r)) ? `${name(r)} ${r.plekken[0].code}` : name(r)]));
}

export type Phase = { code: string; role: string | null; group: Group };
/** De twee posities van een plek. De roltest ging over rollen met bal, dus zonder bal telt alleen de positie. */
export function phasesOf(p: Pick<Plek, "ip" | "oop" | "role">): [Phase, Phase] {
  const group = (code: string): Group => SLOT_GROUP[(SLOTS.has(code) ? code : "MC") as Slot];
  return [{ code: p.ip, role: p.role, group: group(p.ip) }, { code: p.oop, role: null, group: group(p.oop) }];
}

/** Positie waar een speler op deze plek staat zonder bal, als dat een andere is. */
export const otherPhase = (p: Plek) => (p.oop !== p.ip ? p.oop : null);
const FAM_KEY: Record<string, string> = { ST: "stc" };
export function familiarityAt(positions: Positions | undefined, code: string): number {
  return positions?.[FAM_KEY[code] ?? code.toLowerCase()] ?? 0;
}

/** Fase waarin hij zijn positie niet genoeg kent, bijvoorbeeld "met bal MR 8". Leeg als alles goed is. */
export function phaseGap(positions: Positions | undefined, p: Pick<Plek, "ip" | "oop">): string | null {
  const gaps = [["met bal", p.ip], ["zonder bal", p.oop]]
    .map(([phase, code]) => ({ phase, code, fam: familiarityAt(positions, code) }))
    .filter((x) => x.fam < MIN_FAMILIARITY);
  return gaps.length ? gaps.map((x) => `${x.phase} ${x.code} ${x.fam}`).join(", ") : null;
}
