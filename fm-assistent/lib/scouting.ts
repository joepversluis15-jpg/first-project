import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { supabaseAdmin } from "./supabase/admin";
import type { Save } from "./fm";
import { fold, namesClose } from "./names";
import { ATTR_KEYS } from "./attributes";
import { cleanMoney } from "./verdict";
import { assignRows, estimate, type StarRow } from "./stars";

// Model via de Vercel AI Gateway (AI_GATEWAY_API_KEY lokaal, OIDC op Vercel). Gemini 2.5 Flash valt
// onder het gratis maandtegoed (getest op 7 dec 2026), leest screenshots goed en kost ~0,1 cent per stuk.
const MODEL = process.env.AI_VISION_MODEL || "google/gemini-2.5-flash";

// Extra rem bovenop het gratis tegoed: nooit meer dan dit aantal screenshots per 24 uur.
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 150);


const POSITION_CODES = ["GK", "DC", "DL", "DR", "WBL", "WBR", "DM", "MC", "ML", "MR", "AMC", "AML", "AMR", "ST"] as const;

const playerSchema = z.object({
  name: z.string().describe("Naam zoals in beeld"),
  club: z.string().nullable(),
  age: z.number().int().nullable(),
  nationality: z.string().nullable(),
  positions: z.array(z.enum(POSITION_CODES)).describe("Natuurlijke posities omgezet naar deze codes"),
  position_text: z.string().nullable().describe("Positie zoals FM hem toont, bv. 'AM (RL), ST (C)'"),
  recommendation: z.string().nullable().describe("Alleen de letterbeoordeling van de scout (A t/m E, eventueel met + of -). Statuslabels zoals 'Sct', 'Inj', 'Wnt', 'Lst' zijn géén beoordeling: dan null."),
  knowledge: z.number().int().nullable().describe("Kennisniveau in procenten, 0-100"),
  attributes: z
    .array(z.object({ key: z.enum(ATTR_KEYS), min: z.number().int(), max: z.number().int() }))
    .describe("Alleen attributen met een zichtbare waarde. Exact getal: min = max. Bereik '12-15': min 12, max 15."),
  value_text: z.string().nullable().describe("Transferwaarde zoals in beeld"),
  asking_text: z.string().nullable().describe("Vraagprijs zoals in beeld"),
  wage_text: z.string().nullable(),
  contract_text: z.string().nullable().describe("Einddatum contract zoals in beeld"),
  notes: z.string().nullable().describe("Korte samenvatting van wat de scout schrijft (pluspunten, minpunten), in het Nederlands"),
});
// De sterren zelf leest lib/stars.ts uit de pixels; het model wijst alleen aan waar elke speler staat.
const scoutedSchema = z.object({
  potential_first: z.boolean().describe("true alleen als de kolom of het kopje met potentiële sterren ('Potential') links van de huidige ('Ability', 'Current Ability') staat"),
  players: z.array(playerSchema.extend({ name_y: z.number().nullable().describe("Verticale positie van het midden van de naam in de afbeelding, 0 (boven) tot 1000 (onder)") })),
});
const starValue = z.number().min(0).max(5).nullable();
const range = z.object({ min: z.number(), max: z.number() });
export const starRowsSchema = z.array(z.object({ y: z.number().min(0).max(1), strips: z.array(range).max(20) })).max(200);
/** Wat de browser na jouw controle terugstuurt: dezelfde velden, plus de gekoppelde speler. */
export const reviewSchema = z.array(playerSchema.extend({
  ca_stars: starValue,
  pa_stars: starValue,
  name: z.string().trim().min(1).max(80),
  attributes: z.array(z.object({ key: z.enum(ATTR_KEYS), min: z.number().int().min(1).max(20), max: z.number().int().min(1).max(20) })),
  match_uid: z.number().int().nullable(),
})).max(60);
type Range = z.infer<typeof range>;
/** `star_range`: goud tot en met wit, zoals in beeld. */
export type ExtractedPlayer = z.infer<typeof playerSchema> & { ca_stars: number | null; pa_stars: number | null; star_range?: { ca: Range; pa: Range } | null };

const PROMPT = `Dit is een screenshot uit Football Manager 27: een scoutingrapport, spelersprofiel, shortlist of zoeklijst.
Lees elke speler die in beeld staat uit. Neem alleen over wat zichtbaar is; verzin niets.
- Namen en clubs letterlijk overnemen, inclusief accenten en speciale tekens (é, í, ñ, ç, ø …).
- Attributen: gebruik de Engelse namen uit FM als sleutel (bijv. "Jumping Reach" -> jumping_reach, "Off the Ball" -> off_the_ball, "Work Rate" -> work_rate, "1v1"/"One on Ones" -> one_on_ones).
  Een verborgen of onbekend attribuut ("-", "?", leeg of grijs zonder getal) laat je weg. Een bereik als "11-14" is min 11, max 14.
- Sla de sterren over; geef de spelers van boven naar beneden, elk met de hoogte van zijn naam.
- Aanbeveling: de letter of het label dat de scout geeft (A, B, C, eventueel met + of -), anders null.
- Kennis: het percentage scoutingkennis als het in beeld staat.
- Posities: zet de natuurlijke posities om naar de codes. "D (C)" -> DC, "D (RL)" -> DR en DL, "WB (L)" -> WBL, "M (C)" -> MC, "AM (RL)" -> AMR en AML, "M/AM (C)" -> MC en AMC, "ST (C)" -> ST.
Staat er geen speler in beeld, geef dan een lege lijst.`;

export class LimitError extends Error {}

export async function extractScreenshot(image: Uint8Array, mediaType: string, starRows: StarRow[]): Promise<ExtractedPlayer[]> {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db.from("fm_ai_calls").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) {
    throw new LimitError(`Daglimiet van ${DAILY_LIMIT} screenshots bereikt. Probeer het morgen opnieuw.`);
  }

  try {
    const { output, usage } = await generateText({
      model: MODEL,
      output: Output.object({ schema: scoutedSchema }),
      // Een lijst van 13 spelers is ~4.000 tokens JSON. Gemini "dacht" eerst 6.000+ tokens na en liep
      // dan tegen de grens, waardoor het antwoord halverwege stopte. Overtypen vraagt geen nadenken.
      maxOutputTokens: 32000,
      providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "file", data: image, mediaType },
          ],
        },
      ],
    });
    await db.from("fm_ai_calls").insert({ model: MODEL, ok: true, input_tokens: usage.inputTokens, output_tokens: usage.outputTokens });
    const rows = assignRows(output.players.map((p) => (p.name_y == null ? null : p.name_y / 1000)), starRows);
    return output.players.map((p, i) => {
      const [left, right] = rows[i]?.strips ?? [];
      if (!left || !right) return { ...p, ca_stars: null, pa_stars: null, star_range: null };
      const [ca, pa] = output.potential_first ? [right, left] : [left, right];
      return { ...p, ca_stars: estimate(ca), pa_stars: estimate(pa), star_range: { ca, pa } };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.from("fm_ai_calls").insert({ model: MODEL, ok: false, message: msg.slice(0, 500) });
    // Gratis tegoed op (402) of model niet meer gratis (403): duidelijk melden, nooit stil doorbetalen.
    if (/credit|402|Free tier/i.test(msg)) throw new LimitError("Het gratis AI-tegoed van deze maand is op of dit model is niet gratis. Er is niets betaald.");
    throw e;
  }
}

// ---------------------------------------------------------------- koppelen aan de save

export type Candidate = { uid: number; name: string; club_name: string | null; age: number | null; club_uid?: number | null };

/** Alleen een echte scoutbeoordeling (A-E met eventueel + of -); statuslabels als "Sct" of "Inj" niet. */
export function cleanGrade(g: string | null): string | null {
  const t = g?.trim().toUpperCase().replace("−", "-") ?? "";
  return /^[A-E][+-]?$/.test(t) ? t : null;
}

export async function candidateByUid(save: Save, uid: number): Promise<Candidate | null> {
  const { data, error } = await supabaseAdmin().from("fm_players").select("uid,name,club_name,age,club_uid")
    .eq("sync_id", save.current_sync_id!).eq("uid", uid).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Candidate | null;
}

/** Zoekt de speler in de save op naam, en bij twijfel op club en leeftijd. */
export async function matchPlayer(save: Save, p: ExtractedPlayer): Promise<Candidate | null> {
  // Lijstweergaven kappen namen af ("Josh Stephe..."): de puntjes tellen niet mee.
  const parts = p.name.replace(/[.…]/g, " ").split(/\s+/).filter((x) => x.length > 1);
  const last = parts.at(-1);
  if (!last) return null;
  const { data, error } = await supabaseAdmin()
    .from("fm_players")
    .select("uid,name,club_name,age")
    .eq("sync_id", save.current_sync_id!)
    .ilike("name", `%${last}%`)
    .limit(200);
  if (error) throw new Error(error.message);
  const cands = (data ?? []) as Candidate[];
  const target = fold(p.name);
  const club = p.club ? fold(p.club) : null;
  const score = (c: Candidate) => {
    let s = 0;
    const n = fold(c.name);
    if (n === target) s += 5;
    else if (parts.every((x) => n.includes(fold(x)))) s += 3;
    else if (n.includes(fold(last))) s += 1;
    if (club && c.club_name && (fold(c.club_name).includes(club) || club.includes(fold(c.club_name)))) s += 3;
    if (p.age != null && c.age != null && Math.abs(c.age - p.age) <= 1) s += 2;
    return s;
  };
  const ranked = cands.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s);
  const [best, second] = ranked;
  if (best && best.s >= 5 && !(second && second.s === best.s)) return best.c;
  return matchByClub(save, p); // naam niet (eenduidig) gevonden
}

/**
 * Terugval als de naam niet letterlijk klopt, bv. "Chrif" voor "Chérif": zoek binnen dezelfde club
 * en leeftijd naar een naam met hooguit 2 tekens verschil. Alleen bij precies één kandidaat.
 */
async function matchByClub(save: Save, p: ExtractedPlayer): Promise<Candidate | null> {
  const clubWord = (p.club ?? "").split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, "")).find((w) => w.length >= 4);
  if (!clubWord || p.age == null) return null;
  const { data, error } = await supabaseAdmin()
    .from("fm_players")
    .select("uid,name,club_name,age")
    .eq("sync_id", save.current_sync_id!)
    .ilike("club_name", `%${clubWord.slice(0, 4)}%`)
    .gte("age", p.age - 1)
    .lte("age", p.age + 1)
    .limit(300);
  if (error) throw new Error(error.message);
  const hits = ((data ?? []) as Candidate[]).filter((c) => namesClose(c.name, p.name));
  return hits.length === 1 ? hits[0] : null;
}

// ---------------------------------------------------------------- opslaan

type Row = {
  id: string;
  player_uid: number | null;
  name: string;
  club_name: string | null;
  attributes: Record<string, { min: number; max: number }>;
  [k: string]: unknown;
};

/** Slaat een uitgelezen speler op en geeft het id van zijn rapport terug. Een bestaand rapport wordt aangevuld, niet overschreven. */
export async function saveScouted(save: Save, p: ExtractedPlayer, match: Candidate | null): Promise<string> {
  const db = supabaseAdmin();
  const uid = match?.uid ?? null;
  let existing: Row | null = null;
  if (uid != null) {
    const { data } = await db.from("fm_scouted").select("*").eq("save_id", save.id).eq("player_uid", uid).maybeSingle();
    existing = data as Row | null;
  }
  if (!existing) {
    const { data } = await db.from("fm_scouted").select("*").eq("save_id", save.id).is("player_uid", null).ilike("name", p.name).limit(1);
    existing = (data?.[0] as Row | undefined) ?? null;
  }

  const attrs = Object.fromEntries(p.attributes.map((a) => [a.key, { min: Math.min(a.min, a.max), max: Math.max(a.min, a.max) }]));
  const fields = {
    // Gekoppeld: volledige naam en club uit de save (geen kwaliteitsgegevens, wel leesbaarder).
    name: match?.name ?? p.name, club_name: match?.club_name ?? p.club, age: p.age, nationality: p.nationality,
    position: p.position_text, ca_stars: p.ca_stars, pa_stars: p.pa_stars, recommendation: cleanGrade(p.recommendation),
    knowledge: p.knowledge, value_text: cleanMoney(p.value_text), asking_text: cleanMoney(p.asking_text), wage_text: cleanMoney(p.wage_text),
    contract_text: p.contract_text, notes: p.notes,
  };
  const keep = <T,>(next: T | null, prev: unknown) => (next ?? prev ?? null);

  if (existing) {
    const merged: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) merged[k] = keep(v, existing[k]);
    const prevExtra = (existing.extra as { positions?: string[] } | null) ?? {};
    const allAttrs = { ...existing.attributes, ...attrs };
    const linked = uid ?? existing.player_uid;
    const { error } = await db.from("fm_scouted").update({
      ...merged,
      player_uid: linked,
      attributes: allAttrs,
      extra: { ...prevExtra, positions: p.positions.length ? p.positions : prevExtra.positions ?? [] },
      updated_at: new Date().toISOString(),
    }).eq("id", existing.id);
    if (error) throw new Error(error.message);
    await saveScoutHistory(save, linked, merged as typeof fields, allAttrs);
    return existing.id;
  }
  const { data, error } = await db.from("fm_scouted").insert({
    save_id: save.id, player_uid: uid, ...fields, attributes: attrs, extra: { positions: p.positions },
  }).select("id").single();
  if (error) throw new Error(error.message);
  await saveScoutHistory(save, uid, fields, attrs);
  return data.id;
}

/**
 * Momentopname van wat de scouts op deze in-game datum weten. Alleen voor spelers die aan de save
 * gekoppeld zijn; een tweede scan op dezelfde datum overschrijft de eerste.
 */
async function saveScoutHistory(
  save: Save, uid: number | null,
  f: { name: string; club_name: string | null; age: number | null },
  attributes: Record<string, { min: number; max: number }>,
) {
  if (uid == null || !save.in_game_date) return;
  const { error } = await supabaseAdmin().from("fm_player_history").upsert({
    save_id: save.id, player_uid: uid, source: "scout", in_game_date: save.in_game_date,
    recorded_at: new Date().toISOString(), name: f.name, club_name: f.club_name, age: f.age, attributes,
  });
  if (error) throw new Error(error.message);
}
