// De zichtbare FM-attributen in de volgorde van FM: technisch, mentaal, fysiek, keeper.
export const ATTR_KEYS = [
  "crossing", "dribbling", "finishing", "first_touch", "free_kick_taking", "heading", "long_shots",
  "long_throws", "marking", "passing", "penalty_taking", "tackling", "technique", "aggression",
  "anticipation", "bravery", "composure", "concentration", "decisions", "determination", "flair",
  "leadership", "off_the_ball", "positioning", "teamwork", "vision", "work_rate", "acceleration",
  "agility", "balance", "jumping_reach", "natural_fitness", "pace", "stamina", "strength",
  "aerial_reach", "command_of_area", "communication", "eccentricity", "handling", "kicking",
  "one_on_ones", "punching", "reflexes", "rushing_out", "throwing", "corners",
] as const;

/** Alleen voor keepers zichtbaar in FM. */
export const GK_ONLY = new Set<string>([
  "aerial_reach", "command_of_area", "communication", "eccentricity", "handling", "kicking",
  "one_on_ones", "punching", "reflexes", "rushing_out", "throwing",
]);

const SPECIAL: Record<string, string> = { one_on_ones: "One on Ones", off_the_ball: "Off the Ball", command_of_area: "Command of Area" };

/** "jumping_reach" -> "Jumping Reach", zoals FM het schrijft. */
export const attrLabel = (key: string) =>
  SPECIAL[key] ?? key.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
