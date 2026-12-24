// Individuele trainingsfocus. Uit een studie op FM-Arena (thread 549, 409 spelersseizoenen in FM27): zonder focus halveert
// de groei van Pace en Acceleration. Welke focus past, hangt af van wat op zijn positie het meest oplevert.
import type { Group } from "./scoring.ts";

/** Ouder dan dit verandert een focus weinig meer: groei in CA is dan bijna op (zie GROWTH in potential.ts). */
const MAX_AGE = 24;

export function trainingFocus(age: number | null, g: Group | undefined, a: Record<string, number> | null): { focus: string; why: string } | null {
  if (!a || !g || age == null || age > MAX_AGE) return null;
  const v = (k: string) => a[k] ?? 0;
  if (g === "GK") {
    return v("reflexes") >= 15 ? { focus: "Agility and Balance", why: "zijn Reflexes zijn al goed" } : { focus: "Shot Stopping", why: "Reflexes leveren een keeper het meest op" };
  }
  if ((g === "FB" || g === "DM" || g === "DM/CB") && v("stamina") < 13) return { focus: "Endurance", why: `Stamina ${v("stamina")} is laag voor deze positie` };
  const quick = Math.min(v("pace"), v("acceleration"));
  if (g === "CB" && quick >= 12) return { focus: "Resistance", why: "Jumping Reach telt hier het zwaarst en hij is snel genoeg" };
  if (g === "ST" && quick >= 15) return { focus: "Chance Conversion", why: "hij is al snel genoeg" };
  return { focus: "Quickness", why: "Pace en Acceleration leveren het meest op" };
}
