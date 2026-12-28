# /// script
# requires-python = ">=3.12"
# dependencies = ["fmsave==0.22.0", "httpx>=0.27", "python-dotenv>=1.0"]
# ///
"""Leest Football Manager-saves met fmsave en zet de data in Supabase.

Gebruik (vanuit deze map):
    uv run fm_sync.py watch            # blijft draaien, synct elke nieuwe save
    uv run fm_sync.py once             # synct de nieuwste save van elke carrière één keer
    uv run fm_sync.py once PAD.fm      # synct één bestand
    uv run fm_sync.py dump PAD.fm      # schrijft de data naar dump.json, zonder upload

Het script leest altijd een kopie van de save, nooit het origineel, en schrijft niets in je
games-map. Instellingen staan in .env naast dit bestand (zie .env.example).
"""

from __future__ import annotations

import json
import msvcrt
import os
import re
import shutil
import sys
import tempfile
import time
import uuid
import warnings
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path

import httpx
from dotenv import load_dotenv

warnings.simplefilter("ignore")  # fmsave waarschuwt per tabel over de FM27-build; dat staat in de log
import fmsave  # noqa: E402
from fmsave.readers import players as fmsave_players  # noqa: E402

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

GAMES_DIR = Path(os.environ.get("FM_GAMES_DIR", r"C:\Documents\Sports Interactive\Football Manager 27\games"))
MIN_CA = 60  # spelers daaronder zijn voor competitie en scouting niet relevant
BATCH = 1000
POLL_SECONDS = 20
STABLE_SECONDS = 15  # FM moet zo lang klaar zijn met schrijven voordat we lezen

ATTRS = [
    "crossing", "dribbling", "finishing", "heading", "long_shots", "marking", "off_the_ball",
    "passing", "penalty_taking", "tackling", "vision", "handling", "aerial_reach",
    "command_of_area", "communication", "kicking", "throwing", "anticipation", "decisions",
    "one_on_ones", "positioning", "reflexes", "first_touch", "technique", "flair", "corners",
    "teamwork", "work_rate", "long_throws", "eccentricity", "rushing_out", "punching",
    "acceleration", "free_kick_taking", "strength", "stamina", "pace", "jumping_reach",
    "leadership", "dirtiness", "balance", "bravery", "consistency", "aggression", "agility",
    "important_matches", "injury_proneness", "versatility", "natural_fitness", "determination",
    "composure", "concentration",
]
POSITIONS = ["gk", "dl", "dc", "dr", "dm", "ml", "mc", "mr", "aml", "amc", "amr", "stc", "wbl", "wbr"]
LIGHT_DROP = {
    "growth_tier", "positions", "attributes", "personality", "left_foot", "right_foot",
    "sharpness", "condition", "height_cm", "team_slot", "squad_status", "loan_parent_club_uid",
}
PERSONALITY = ["adaptability", "ambition", "loyalty", "pressure", "professionalism", "sportsmanship", "temperament", "controversy"]


# ---------------------------------------------------------------- welke bestanden

BACKUP = re.compile(r"^last save overwrite backup", re.I)
VERSIONED = re.compile(r" \(v\d+\)\.fm$", re.I)


def career_saves(folder: Path) -> list[Path]:
    """De hoofdsave van elke carrière: geen overwrite-backups en geen (v02)-kopieën."""
    return sorted(
        p for p in folder.glob("*.fm") if not BACKUP.match(p.name) and not VERSIONED.search(p.name)
    )


def save_id_for(path: Path) -> str:
    return re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-")


# ---------------------------------------------------------------- uitlezen

TIER_OFFSET = 7  # aantal bytes na het begin van CA; bron: caiograco, FM-Arena thread 115


@contextmanager
def growth_tiers():
    """Vangt per speler het verborgen groeiplafond (1-5, 0 = nog niet bepaald) op terwijl fmsave de spelers leest.

    fmsave kent dit veld nog niet. Verandert er iets in fmsave, dan blijft het leeg en gaat de sync gewoon door."""
    tiers: dict[int, int] = {}
    decoder = getattr(fmsave_players, "PlayerDecoder", None)
    original = getattr(decoder, "decode", None)
    if original is None:
        yield tiers
        return

    def decode(self, game_db, record_offset, *args, **kwargs):
        result = original(self, game_db, record_offset, *args, **kwargs)
        try:
            tiers[result[0].uid] = game_db[record_offset + self.layout.current_ability_offset + TIER_OFFSET]
        except Exception:  # noqa: BLE001 -- een extraatje mag het lezen nooit laten mislukken
            pass
        return result

    decoder.decode = decode
    try:
        yield tiers
    finally:
        decoder.decode = original


def trusted(tiers: dict[int, int]) -> dict[int, int]:
    """Alleen gebruiken als de waarden eruitzien als een plafond: na een update van FM kan het veld verschuiven."""
    values = list(tiers.values())
    if not values or max(values) > 5 or len(set(values) - {0}) < 5:
        if values:
            log("  Groeiplafond niet herkend in deze save; overgeslagen")
        return {}
    return tiers

def iso(d: date | None) -> str | None:
    return d.isoformat() if d else None


def is_men(club) -> bool:
    return club.gender is not None and club.gender.raw == 0


STANDING_KEYS = ("played", "won", "drawn", "lost", "goals_for", "goals_against", "points")


def pick_competitions(tables, fixtures, clubs: dict, nation: int, managed_uid: int) -> list[dict]:
    """Alle divisies (18-26 herenclubs) in het land van je club, één rij per competitie.

    FM bewaart soms een oude tabel naast de nieuwe, en in de voorbereiding (juli) is er nog geen
    tabel. Daarom bepaalt het speelschema van het huidige seizoen welke clubs in een divisie zitten;
    een tabel telt alleen als hij daarbij past. Zonder passende tabel rekenen we de stand uit de
    gespeelde wedstrijden (in de voorbereiding: alles 0). Van dubbele tabellen houden we er één.
    """

    def domestic(uids) -> bool:
        if not 18 <= len(uids) <= 26:
            return False
        members = [clubs.get(u) for u in uids]
        return all(c and is_men(c) and c.nation_id == nation for c in members)

    # Clubs per competitie in het huidige seizoen: het laatste seizoen waarin jouw club speelt.
    per_season: dict[tuple[int, int], set[int]] = {}
    own_seasons = set()
    for f in fixtures:
        if f.competition_id is None or f.season_start_year is None or f.home_team_slot or f.away_team_slot:
            continue
        key = (f.competition_id, f.season_start_year)
        per_season.setdefault(key, set()).update((f.home_club_uid, f.away_club_uid))
        if managed_uid in (f.home_club_uid, f.away_club_uid):
            own_seasons.add(f.season_start_year)
    season = max(own_seasons, default=None)
    current = {c: uids for (c, s), uids in per_season.items() if s == season and domestic(uids)}

    def as_rows(tb) -> list[dict]:
        return [{"position": r.position, "club_uid": r.club_uid, **{k: getattr(r, k) for k in STANDING_KEYS}} for r in tb.rows]

    best: dict[int, tuple[int, list[dict]]] = {}
    for tb in tables:
        uids = {r.club_uid for r in tb.rows}
        if tb.competition_id is None or not domestic(uids):
            continue
        want = current.get(tb.competition_id)
        if want is not None and want != uids:
            continue  # tabel van vorig seizoen
        if tb.competition_id not in best or len(uids) > best[tb.competition_id][0]:
            best[tb.competition_id] = (len(uids), as_rows(tb))

    comps = {cid: rows for cid, (_, rows) in best.items()}
    for cid, uids in current.items():
        if cid not in comps:
            comps[cid] = standings_from_fixtures(cid, season, uids, fixtures, clubs)
    return [{"competition_id": cid, "nation_id": nation, "standings": rows} for cid, rows in comps.items()]


def standings_from_fixtures(cid: int, season: int, uids: set[int], fixtures, clubs: dict) -> list[dict]:
    st = {u: dict.fromkeys(STANDING_KEYS, 0) for u in uids}
    for f in fixtures:
        if f.competition_id != cid or f.season_start_year != season or not f.played:
            continue
        if f.home_team_slot or f.away_team_slot or f.home_club_uid not in st or f.away_club_uid not in st:
            continue
        for me, gf, ga in ((f.home_club_uid, f.home_goals, f.away_goals), (f.away_club_uid, f.away_goals, f.home_goals)):
            r = st[me]
            res = "won" if gf > ga else "drawn" if gf == ga else "lost"
            r["played"] += 1
            r["goals_for"] += gf
            r["goals_against"] += ga
            r[res] += 1
            r["points"] += {"won": 3, "drawn": 1, "lost": 0}[res]
    order = sorted(uids, key=lambda u: (-st[u]["points"], st[u]["goals_against"] - st[u]["goals_for"],
                                        -st[u]["goals_for"], clubs[u].short_name or ""))
    return [{"position": i + 1, "club_uid": u, **st[u]} for i, u in enumerate(order)]


# ---------------------------------------------------------------- eigen club: tactiek, opstelling, cijfers

# Positienummers zoals fmsave ze geeft; 5 en 6 (wingbacks) hebben daar nog geen naam.
POS_CODE = {0: "GK", 2: "DR", 3: "DL", 4: "DC", 5: "WBR", 6: "WBL", 7: "DM", 8: "MR", 9: "ML", 10: "MC",
            11: "AMR", 12: "AML", 13: "AMC", 14: "ST"}
LEFT, RIGHT = 1 << 20, 1 << 21  # kant van een centrale plek (DCL, MCR, STL ...)


def spot(positions, mask: int) -> tuple[str | None, str]:
    code = POS_CODE.get(positions[0].raw) if positions else None
    if code and code[-1] in "LR":
        return code, code[-1]
    return code, "L" if mask & LEFT else "R" if mask & RIGHT else "C"


def tactic_rows(tactics, club_uid: int) -> list[dict]:
    """Jouw tactieken: per plek positie en rol met en zonder bal.

    De plekken zonder bal staan in een eigen volgorde; out_of_possession_position_index zegt bij welke
    plek de speler dan hoort. Een rol die fmsave niet zeker weet is None: de site laat je die kiezen.
    """
    out = []
    for t in tactics:
        if t.club_uid != club_uid or t.team_slot != 0:
            continue
        slots = []
        for sl in t.slots:
            other = t.slots[sl.unknown["out_of_possession_position_index"]]
            ip, ip_side = spot(sl.in_possession_positions, sl.in_possession_mask)
            oop, oop_side = spot(other.out_of_possession_positions, other.out_of_possession_mask)
            slots.append({
                "n": sl.number, "ip": ip, "ip_side": ip_side, "ip_role": sl.in_possession_role,
                "oop": oop, "oop_side": oop_side, "oop_role": other.out_of_possession_role,
            })
        label = getattr(t.mentality, "label", None)
        out.append({"index": t.index, "name": t.name, "mentality": getattr(label, "name", None), "slots": slots})
    return out


# Alleen de losse soorten: "overall" en de kalenderjaartotalen tellen dezelfde wedstrijden nog eens.
OFFICIAL = {"league", "cup", "continental"}


def season_totals(stats, club_uid: int) -> list[dict]:
    """Seizoenscijfers per speler, alle officiële wedstrijden opgeteld (geen oefenduels)."""
    fields = {
        "starts": "starts", "subs": "substitute_appearances", "minutes": "minutes", "goals": "goals", "assists": "assists",
        "xg": "expected_goals", "npxg": "non_penalty_expected_goals", "xa": "expected_assists",
        "clean_sheets": "clean_sheets", "conceded": "goals_allowed", "xg_prevented": "expected_goals_prevented",
        "mistakes": "mistakes_leading_to_goal",
    }
    out: dict[int, dict] = {}
    for x in stats:
        if x.club_uid != club_uid or x.team_slot != 0 or x.kind.value not in OFFICIAL:
            continue
        r = out.setdefault(x.player_uid, {"uid": x.player_uid, **dict.fromkeys(fields, 0), "_sum": 0.0, "_n": 0})
        for k, attr in fields.items():
            r[k] += getattr(x, attr) or 0
        if x.average_rating and x.rated_appearances:
            r["_sum"] += x.average_rating * x.rated_appearances
            r["_n"] += x.rated_appearances
    for r in out.values():
        total, n = r.pop("_sum"), r.pop("_n")
        r["rating"] = round(total / n, 2) if n else None
        for k in ("xg", "npxg", "xa", "xg_prevented"):
            r[k] = round(r[k], 2)
    return list(out.values())


FRIENDLY = 131  # competitie-id van oefenduels, ook die tegen je eigen beloften


def match_rows(fixtures, team_stats, player_stats, club_uid: int) -> list[dict]:
    """Gespeelde officiële wedstrijden van je eerste elftal, met de cijfers en opstelling die de save nog heeft."""
    out = {}
    for f in fixtures:
        home = f.home_club_uid == club_uid and f.home_team_slot == 0
        away = f.away_club_uid == club_uid and f.away_team_slot == 0
        if not f.played or f.date is None or f.competition_id == FRIENDLY or home == away:
            continue
        us, them = ("home", "away") if home else ("away", "home")
        get = lambda side, k: getattr(f, f"{side}_{k}")  # noqa: B023, E731 -- meteen gebruikt
        out[f.date, get(them, "team_id")] = {
            "date": iso(f.date), "opponent_team_id": get(them, "team_id"), "opponent": get(them, "club_name") or "onbekend", "home": home,
            "competition_id": f.competition_id, "goals_for": get(us, "goals"), "goals_against": get(them, "goals"),
            "xg_for": None, "xg_against": None, "shots_for": None, "shots_against": None, "possession": None, "lineup": [],
            "_us": get(us, "team_id"),
        }
    for x in team_stats:
        for other, side in ((x.away_team_id, "for" if x.team_id == x.home_team_id else "against"), (x.home_team_id, "for" if x.team_id == x.away_team_id else "against")):
            r = out.get((x.date, other))
            if r is None or r["_us"] not in (x.home_team_id, x.away_team_id):
                continue
            r[f"xg_{side}"] = round(x.expected_goals, 2)
            r[f"shots_{side}"] = x.shots
            if side == "for":
                r["possession"] = x.possession_percent
    # Op datum, competitie en tegenstander: zo tellen ook spelers mee die inmiddels weg zijn.
    for x in player_stats:
        r = out.get((x.date, x.opponent_team_id))
        if r is None or not x.has_stats or x.competition_id != r["competition_id"] or x.position is None:
            continue
        code = POS_CODE.get(x.position.raw.bit_length() - 1) if x.position.raw else None
        if code:
            r["lineup"].append({"uid": x.player_uid, "name": x.player_name, "code": code, "min": x.minutes or 0, "sub": x.entered_at_minute is not None,
                                "g": x.goals or 0, "a": x.assists or 0, "r": round(x.rating, 1) if x.rating else None})
    return [{k: v for k, v in out[key].items() if k != "_us"} for key in sorted(out)]


def next_fixtures(rows, club_uid: int, today) -> list[dict]:
    """De eerste zes wedstrijden van je eerste elftal. De save bewaart sommige wedstrijden dubbel."""
    out = {}
    for f in rows:
        home = f.home_club_uid == club_uid and f.home_team_slot == 0
        away = f.away_club_uid == club_uid and f.away_team_slot == 0
        if f.date is None or f.date < today or f.played or not (home or away):
            continue
        opponent = f.away_club_name if home else f.home_club_name
        out[f.date, opponent] = {"date": iso(f.date), "competition_id": f.competition_id, "home": home, "opponent": opponent or "onbekend"}
    return [out[k] for k in sorted(out, key=lambda k: k[0])][:6]


def injuries(rows, squad: set[int], today) -> list[dict]:
    """Wie nu geblesseerd is. Bij de soort "typed" is de datum de dag waarop hij terug verwacht wordt."""
    out = {}
    for x in rows:
        if x.kind.value != "typed" or x.player_uid not in squad or x.date is None or x.date <= today:
            continue
        if x.player_uid not in out or iso(x.date) > out[x.player_uid]["back"]:
            out[x.player_uid] = {"uid": x.player_uid, "back": iso(x.date), "type": x.type_name}
    return list(out.values())


def bans(rows, squad: set[int]) -> list[dict]:
    return [{"uid": x.player_uid, "scope": x.scope.value, "competition_id": x.competition_id} for x in rows if x.player_uid in squad]


def promises(rows, squad: set[int]) -> list[dict]:
    """Beloftes aan je spelers. Kent fmsave de soort niet, dan bewaren we het nummer."""
    return [{"uid": x.player_uid, "kind": x.kind.label.name if x.kind.label.value >= 0 else str(x.kind.raw), "due": iso(x.deadline)}
            for x in rows if x.player_uid in squad]


def club_state(s, club_uid: int) -> dict:
    """Alles over je eigen club. Een onderdeel dat fmsave niet kan lezen blijft leeg; de sync gaat door."""

    def attempt(name, read, empty):
        try:
            return read()
        except Exception as e:  # noqa: BLE001
            log(f"  {name} niet gelezen: {type(e).__name__}: {str(e)[:120]}")
            return empty

    def finances():
        months = [x for x in s.finances() if x.club_uid == club_uid]
        if not months:
            return None
        m = max(months, key=lambda x: x.month)
        return {"month": iso(m.month), "balance": m.balance, "transfer_budget": m.transfer_budget_remaining,
                "wage_budget": m.wage_budget_weekly, "wage_payroll": m.wage_payroll_weekly}

    today = s.info.game_date
    squad = {p.uid for p in s.players() if p.club_uid == club_uid}

    return {
        "matchday": {
            "fixtures": attempt("Programma", lambda: next_fixtures(s.fixtures(), club_uid, today), None),
            "injuries": attempt("Blessures", lambda: injuries(s.injuries(), squad, today), None),
            "bans": attempt("Schorsingen", lambda: bans(s.suspensions(), squad), None),
            "promises": attempt("Beloftes", lambda: promises(s.player_promises(), squad), None),
        },
        "tactics": attempt("Tactieken", lambda: tactic_rows(s.tactics(), club_uid), []),
        "selection": attempt("Opstelling", lambda: [
            {"slot": x.slot, "uid": x.player_uid, "sub": x.substitute}
            for x in s.selections() if x.club_uid == club_uid and x.team_slot == 0], []),
        "season_stats": attempt("Seizoenscijfers", lambda: season_totals(s.player_season_stats(), club_uid), []),
        "finances": attempt("Financiën", finances, None),
    }


def extract(path: Path) -> dict:
    """Alle data die de site nodig heeft, uit één save."""
    t0 = time.time()
    s = fmsave.open(path)
    try:
        info = s.info
        managed = list(s.managed_clubs())
        if not managed:
            raise RuntimeError("Geen club gevonden die jij managet in deze save.")
        mc = managed[0]

        clubs = {c.uid: c for c in s.clubs()}
        home_nation = clubs[mc.club_uid].nation_id

        # Competities: alle divisies (18-26 clubs) van herenteams in het land van je club.
        competitions = pick_competitions(s.league_tables(), s.fixtures(), clubs, home_nation, mc.club_uid)

        # Volledige attributen alleen voor je eigen spelers en de clubs in die competities (voor de
        # vergelijking). Van alle andere spelers alleen wat nodig is om een scoutingrapport aan een
        # speler te koppelen, plus CA en PA voor de verwachting over drie jaar; hun echte attributen gaan bewust niet mee.
        comp_clubs = {r["club_uid"] for comp in competitions for r in comp["standings"]}

        with growth_tiers() as raw_tiers:
            all_players = s.players()
        tiers = trusted(raw_tiers)

        players = []
        for p in all_players:
            club = clubs.get(p.club_uid) if p.club_uid is not None else None
            if club is not None and not is_men(club):
                continue
            own = p.club_uid == mc.club_uid or p.loan_parent_club_uid == mc.club_uid
            if not own and p.ability.current < MIN_CA:
                continue
            detailed = own or p.club_uid in comp_clubs
            c = p.contract
            players.append({
                "uid": p.uid,
                "name": p.name,
                "birth_date": iso(p.birth_date),
                "age": p.age,
                "nation_id": p.nation_id,
                "height_cm": p.height_cm,
                "club_uid": p.club_uid,
                "club_name": p.club_name,
                "team_slot": p.team_slot,
                "detailed": detailed,
                # Van iedereen: de app rekent ermee voor gescoute spelers, maar toont ze alleen van je eigen spelers.
                "ca": p.ability.current,
                "pa": p.ability.potential,
                "growth_tier": tiers.get(p.uid) or None if own else None,  # nooit van andere clubs
                "reputation_current": p.reputation.current,
                "reputation_world": p.reputation.world,
                "natural_positions": list(p.natural_positions),
                "positions": {k: getattr(p.positions, k) for k in POSITIONS} if detailed else None,
                "attributes": {k: getattr(p.attributes, k) for k in ATTRS} if detailed else None,
                "personality": ({k: getattr(p.personality, k) for k in PERSONALITY} if p.personality else None) if detailed else None,
                "left_foot": p.left_foot if detailed else None,
                "right_foot": p.right_foot if detailed else None,
                "transfer_value": p.transfer_value,
                "wage": c.wage if c else None,
                "contract_end": iso(c.end) if c else None,
                "squad_status": (c.squad_status.label.name if c and c.squad_status and hasattr(c.squad_status.label, "name") else None),
                "on_loan": bool(p.on_loan),
                "loan_parent_club_uid": p.loan_parent_club_uid,
                "loan_parent_club_name": p.loan_parent_club_name,
                "loan_end": iso(p.loan_end),
                "sharpness": p.raw_match_sharpness if detailed else None,
                "condition": p.raw_condition if detailed else None,
            })
            if not detailed:  # lege velden weglaten scheelt de helft van de upload
                players[-1] = {k: v for k, v in players[-1].items() if k not in LIGHT_DROP}

        needed = {p["club_uid"] for p in players if p.get("club_uid") is not None}
        needed |= {r["club_uid"] for comp in competitions for r in comp["standings"]}
        needed |= {u for p in players if (u := p.get("loan_parent_club_uid"))}
        club_rows = [
            {"uid": c.uid, "name": c.name, "short_name": c.short_name, "nation_id": c.nation_id, "reputation": c.reputation}
            for uid in needed if (c := clubs.get(uid))
        ]

        try:
            matches = match_rows(s.fixtures(), s.team_match_stats(), s.player_match_stats(), mc.club_uid)
        except Exception as e:  # noqa: BLE001 -- zonder wedstrijden werkt de rest gewoon
            log(f"  Wedstrijden niet gelezen: {type(e).__name__}: {str(e)[:120]}")
            matches = []

        return {
            "matches": matches,
            "save": {
                "file_name": path.name,
                "game_build": info.build,
                "in_game_date": iso(info.game_date),
                "managed_club_uid": mc.club_uid,
                "managed_club_name": mc.club_name,
                "managed_club_reputation": clubs[mc.club_uid].reputation,
                "nation_id": home_nation,
            },
            "clubs": club_rows,
            "competitions": competitions,
            "players": players,
            "state": club_state(s, mc.club_uid),
            "seconds": round(time.time() - t0, 1),
        }
    finally:
        s.close()


# ---------------------------------------------------------------- uploaden

class Supabase:
    def __init__(self) -> None:
        url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
        key = os.environ.get("SUPABASE_SECRET_KEY")
        if not url or not key:
            sys.exit("SUPABASE_URL en SUPABASE_SECRET_KEY ontbreken in sync/.env")
        self.http = httpx.Client(
            base_url=f"{url.rstrip('/')}/rest/v1",
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            timeout=120,
        )

    def _check(self, r: httpx.Response) -> httpx.Response:
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {r.request.method} {r.request.url.path}: {r.status_code} {r.text[:300]}")
        return r

    def insert(self, table: str, rows: list[dict], upsert: bool = False) -> None:
        prefer = "return=minimal" + (",resolution=merge-duplicates" if upsert else "")
        for i in range(0, len(rows), BATCH):
            self._check(self.http.post(f"/{table}", json=rows[i : i + BATCH], headers={"Prefer": prefer}))

    def update(self, table: str, match: dict, values: dict) -> None:
        self._check(self.http.patch(f"/{table}", params={k: f"eq.{v}" for k, v in match.items()}, json=values, headers={"Prefer": "return=minimal"}))

    def count(self, table: str, sync_id: str) -> int:
        r = self._check(self.http.head(f"/{table}", params={"sync_id": f"eq.{sync_id}"}, headers={"Prefer": "count=exact"}))
        return int(r.headers["content-range"].split("/")[-1])

    def delete_other_syncs(self, table: str, save_id: str, keep: str) -> None:
        self._check(self.http.delete(f"/{table}", params={"save_id": f"eq.{save_id}", "sync_id": f"neq.{keep}"}))


def clean_up(db: Supabase, table: str, save_id: str, keep: str) -> None:
    """Oude syncs weggooien. Supabase kapt dit soms af na een paar seconden; een tweede poging lukt dan meestal. Zo niet,
    dan ruimt de volgende sync het op: de nieuwe data staat er al en de site leest alleen die."""
    for attempt in range(3):
        try:
            return db.delete_other_syncs(table, save_id, keep)
        except (RuntimeError, httpx.HTTPError) as e:
            if attempt == 2:
                log(f"  Oude data in {table} niet opgeruimd, volgende keer opnieuw: {e}")
            else:
                time.sleep(1)


def upload(db: Supabase, save_id: str, data: dict) -> int:
    sync_id = str(uuid.uuid4())
    started = datetime.now(timezone.utc).isoformat()
    meta = data["save"]
    db.insert("fm_saves", [{"id": save_id, "name": Path(meta["file_name"]).stem, **meta}], upsert=True)
    db.insert("fm_sync_runs", [{"id": sync_id, "save_id": save_id, "started_at": started, "ok": False}])

    tag = {"save_id": save_id, "sync_id": sync_id}
    db.insert("fm_clubs", [{**tag, **c} for c in data["clubs"]])
    db.insert("fm_competitions", [{**tag, **c} for c in data["competitions"]])
    # PostgREST wil per verzoek dezelfde kolommen in elke rij: volledige en lichte spelers apart.
    for detailed in (True, False):
        db.insert("fm_players", [{**tag, **p} for p in data["players"] if p["detailed"] is detailed])

    db.insert("fm_club_state", [{**tag, **data["state"]}])

    # Pas omschakelen als alles binnen is: de site leest alleen de huidige sync.
    expected = {"fm_clubs": len(data["clubs"]), "fm_competitions": len(data["competitions"]), "fm_players": len(data["players"]), "fm_club_state": 1}
    for table, n in expected.items():
        if (got := db.count(table, sync_id)) != n:
            raise RuntimeError(f"Upload onvolledig: {table} heeft {got} van {n} rijen. De vorige sync blijft staan.")
    db.update("fm_saves", {"id": save_id}, {"current_sync_id": sync_id, "synced_at": datetime.now(timezone.utc).isoformat()})
    for table in ("fm_players", "fm_competitions", "fm_clubs", "fm_club_state"):
        clean_up(db, table, save_id, sync_id)
    db.update("fm_sync_runs", {"id": sync_id}, {
        "ok": True, "finished_at": datetime.now(timezone.utc).isoformat(),
        "player_count": len(data["players"]), "read_seconds": data["seconds"],
    })
    try:
        n = write_history(db, save_id, data)
        log(f"  Geschiedenis: {n} eigen spelers")
    except Exception as e:  # noqa: BLE001 -- de sync zelf is al gelukt
        log(f"  Geschiedenis niet opgeslagen: {e}")
    try:
        log(f"  Wedstrijden: {write_matches(db, save_id, data.get('matches', []))}")
    except Exception as e:  # noqa: BLE001
        log(f"  Wedstrijden niet opgeslagen: {e}")
    return len(data["players"])


def own_history_rows(save_id: str, data: dict) -> list[dict]:
    """Momentopname van je eigen spelers (ook verhuurde): één rij per speler per in-game datum."""
    meta = data["save"]
    club, day = meta["managed_club_uid"], meta["in_game_date"]
    if not day:
        return []
    now = datetime.now(timezone.utc).isoformat()
    return [
        {
            "save_id": save_id, "player_uid": p["uid"], "source": "save", "in_game_date": day, "recorded_at": now,
            "name": p["name"], "club_name": p.get("club_name"), "age": p.get("age"),
            "ca": p.get("ca"), "pa": p.get("pa"), "attributes": p.get("attributes") or {},
        }
        for p in data["players"]
        if p.get("attributes") and (p.get("club_uid") == club or p.get("loan_parent_club_uid") == club)
    ]


def write_history(db: Supabase, save_id: str, data: dict) -> int:
    rows = own_history_rows(save_id, data)
    db.insert("fm_player_history", rows, upsert=True)  # zelfde dag opnieuw gesynct: overschrijven
    return len(rows)


def write_matches(db: Supabase, save_id: str, rows: list[dict]) -> int:
    """De save houdt per speler maar ongeveer twintig wedstrijden vast. Is een opstelling onvolledig, dan blijft de eerder
    opgeslagen opstelling staan en werken we alleen de rest bij."""
    full = [{"save_id": save_id, **r} for r in rows if sum(not x["sub"] for x in r["lineup"]) >= 9]
    part = [{"save_id": save_id, **{k: v for k, v in r.items() if k != "lineup"}} for r in rows if sum(not x["sub"] for x in r["lineup"]) < 9]
    for batch in (full, part):
        if batch:
            db.insert("fm_matches", batch, upsert=True)
    return len(full) + len(part)


LOCK = Path(tempfile.gettempdir()) / "fm-assistent-sync.lock"
DONE = Path(tempfile.gettempdir()) / "fm-assistent-sync.json"


@contextmanager
def only_one(lock: Path | None = None):
    """Eén sync tegelijk op deze pc, ook tussen de achtergrondsync en de knop in de site: elke sync ruimt aan het eind
    alle andere data van die save op, dus ook een halve upload van een ander. Geeft True als er gewacht moest worden.
    Windows laat het slot vanzelf los als het programma stopt."""
    waited = False
    with open(lock or LOCK, "a+b") as f:
        while True:
            try:
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError:
                if not waited:
                    log("Er loopt al een sync; wachten tot die klaar is")
                waited = True
                time.sleep(0.5)
        try:
            yield waited
        finally:
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)


def last_done() -> dict:
    """Per save de bestandstijd van de laatst gelukte sync."""
    try:
        return json.loads(DONE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def sync_file(path: Path, db: Supabase | None) -> None:
    if db is None:
        return read_and_upload(path, None)
    with only_one() as waited:
        mtime = path.stat().st_mtime
        if waited and last_done().get(str(path)) == mtime:
            log(f"{path.name} is net al bijgewerkt")
            return
        read_and_upload(path, db)
        DONE.write_text(json.dumps({**last_done(), str(path): mtime}), encoding="utf-8")


def read_and_upload(path: Path, db: Supabase | None) -> None:
    """Kopieert de save naar een tijdelijke map, leest hem en uploadt."""
    log(f"Lezen: {path.name}")
    with tempfile.TemporaryDirectory(prefix="fm-sync-") as tmp:
        copy = Path(tmp) / "save.fm"
        shutil.copy2(path, copy)
        data = extract(copy)
    data["save"]["file_name"] = path.name
    log(f"  {len(data['players'])} spelers, {len(data['competitions'])} competities, in-game {data['save']['in_game_date']} ({data['seconds']} s)")
    if db is None:
        out = HERE / "dump.json"
        out.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        log(f"  Geschreven naar {out}")
        return
    n = upload(db, save_id_for(path), data)
    log(f"  Geüpload: {n} spelers")


def log(msg: str) -> None:
    print(f"[{datetime.now():%H:%M:%S}] {msg}", flush=True)


def watch(db: Supabase) -> None:
    log(f"Kijkt naar {GAMES_DIR} (stoppen met Ctrl+C)")
    done: dict[Path, float] = {}
    for p in career_saves(GAMES_DIR):  # bestaande saves bij de start één keer bijwerken
        try:
            sync_file(p, db)
            done[p] = p.stat().st_mtime
        except Exception as e:  # noqa: BLE001
            log(f"  Mislukt: {e}")
    while True:
        time.sleep(POLL_SECONDS)
        for p in career_saves(GAMES_DIR):
            try:
                mtime = p.stat().st_mtime
            except FileNotFoundError:
                continue
            if done.get(p) == mtime or time.time() - mtime < STABLE_SECONDS:
                continue
            try:
                sync_file(p, db)
            except Exception as e:  # noqa: BLE001
                log(f"  Mislukt: {e}")
            done[p] = mtime


def main() -> None:
    args = sys.argv[1:] or ["once"]
    cmd, rest = args[0], args[1:]
    if cmd == "dump":
        sync_file(Path(rest[0]), None)
    elif cmd == "once":
        db = Supabase()
        for p in [Path(rest[0])] if rest else career_saves(GAMES_DIR):
            sync_file(p, db)
    elif cmd == "watch":
        watch(Supabase())
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
