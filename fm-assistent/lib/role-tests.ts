// Uitslagen van de roltest van DeliciousFM (FM27, 781.200 wedstrijden, 23 rollen):
// https://fmdelicious.com/forum/topic/12538/fm27-player-attributes-by-role-781-200-matches-23-roles-tested
// points = extra punten per seizoen als dat attribuut in de hele linie van 10 naar 20 gaat.
// retested = herhaald met 6.048 wedstrijden per niveau; anders 1.008 en dus veel ruis.
// Eén tactiek (3-4-2-1). Rollen die hier niet staan zijn niet getest.
import type { Group } from "./scoring.ts";

export type RoleEffect = { points: number; retested: boolean };
const r = (points: number): RoleEffect => ({ points, retested: true });
const o = (points: number): RoleEffect => ({ points, retested: false });

export const ROLE_EFFECTS: Partial<Record<Group, Record<string, Record<string, RoleEffect>>>> = {
  CB: {
    "Ball-Playing Centre-Back": { acceleration: r(7.3), jumping_reach: r(11.1), pace: o(4.8), stamina: r(4.7) },
    "Centre-Back": { acceleration: r(7.7), jumping_reach: r(11.2), pace: r(6.2), stamina: r(4.6) },
    "No-Nonsense Centre-Back": { acceleration: o(2.6), jumping_reach: r(11.0), pace: o(1.9), stamina: r(4.8) },
    // Getest als linie van twee Overlapping en één Ball-Playing: het dichtste bij een OCB.
    "Overlapping Centre-Back": { acceleration: r(6.2), jumping_reach: r(10.8), pace: r(8.0), stamina: o(3.1) },
  },
  FB: {
    "Advanced Wing-Back": { acceleration: o(4.8), jumping_reach: o(3.4), pace: r(9.0), stamina: r(7.4) },
    "Inside Wing-Back": { acceleration: o(0.9), jumping_reach: o(0.6), pace: r(5.4), stamina: o(0.4) },
    "Playmaking Wing-Back": { acceleration: r(3.7), jumping_reach: r(4.4), pace: o(0.9), stamina: o(4.1) },
    "Wing-Back": { acceleration: r(5.6), jumping_reach: o(-0.3), pace: r(8.7), stamina: r(8.1) },
  },
  CM: {
    "Advanced Playmaker": { acceleration: r(5.1), jumping_reach: r(3.1), pace: o(0.3), stamina: o(1.7) },
    "Central Midfielder": { acceleration: o(2.9), jumping_reach: o(4.3), pace: o(3.2), stamina: o(3.2) },
    "Channel Midfielder": { acceleration: r(5.1), jumping_reach: o(4.6), pace: o(4.5), stamina: o(2.9) },
    "Midfield Playmaker": { acceleration: o(0.6), jumping_reach: r(5.3), pace: r(4.5), stamina: r(2.5) },
  },
  AMC: {
    "Advanced Playmaker": { acceleration: o(3.7), jumping_reach: r(5.9), pace: r(6.4), stamina: o(1.2) },
    "Attacking Midfielder": { acceleration: r(3.4), jumping_reach: r(5.7), pace: o(4.4), stamina: o(1.1) },
    "Channel Midfielder": { acceleration: r(4.4), jumping_reach: r(5.9), pace: r(5.1), stamina: r(3.0) },
    "Free Role": { acceleration: r(6.5), jumping_reach: r(6.4), pace: r(4.0), stamina: o(0.8) },
    "Second Striker": { acceleration: r(5.5), jumping_reach: r(8.1), pace: r(6.3), stamina: o(1.5) },
  },
  ST: {
    "Centre Forward": { acceleration: o(-0.2), finishing: o(2.7), jumping_reach: o(2.1), pace: o(4.9), stamina: o(-1.1) },
    "Channel Forward": { acceleration: o(-0.3), finishing: o(2.5), jumping_reach: o(2.5), pace: o(1.3), stamina: o(-1.0) },
    "Deep-Lying Forward": { acceleration: o(-2.2), finishing: o(2.0), jumping_reach: o(2.9), pace: o(-0.5), stamina: o(2.2) },
    "False Nine": { acceleration: o(2.9), finishing: o(-0.5), jumping_reach: o(0.6), pace: o(3.6), stamina: o(0.6) },
    Poacher: { acceleration: o(0.4), finishing: o(3.8), jumping_reach: r(4.1), pace: o(0), stamina: o(0.6) },
    "Target Forward": { acceleration: r(3.8), finishing: o(2.3), jumping_reach: r(4.2), pace: o(0), stamina: o(4.9) },
  },
};
