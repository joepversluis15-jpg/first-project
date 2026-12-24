"""Tests voor gespeelde wedstrijden. Draaien zoals test_competitions.py."""

from datetime import date
from types import SimpleNamespace as NS

from fm_sync import match_rows, write_matches

DAY = date(2030, 1, 9)


def fx(comp=7, played=True, home=1, away=2, home_slot=0):
    return NS(date=DAY, played=played, competition_id=comp, home_club_uid=home, home_team_slot=home_slot, home_team_id=home * 10,
              home_club_name=f"C{home}", home_goals=3, away_club_uid=away, away_team_slot=0, away_team_id=away * 10,
              away_club_name=f"C{away}", away_goals=1)


def team(tid, xg, home=10, away=20):
    return NS(date=DAY, home_team_id=home, away_team_id=away, team_id=tid, expected_goals=xg, shots=10, possession_percent=50)


def man(uid, opponent=20, comp=7, raw=4, entered=None, has=True, rating=7.1):
    return NS(player_uid=uid, player_name=f"P{uid}", date=DAY, competition_id=comp, opponent_team_id=opponent, has_stats=has,
              position=NS(raw=1 << raw), minutes=90, entered_at_minute=entered, goals=1, assists=0, rating=rating)


def test_row_from_our_side_with_only_players_of_that_match():
    men = [man(1), man(2, entered=60, rating=None), man(3, opponent=99), man(4, comp=131), man(5, has=False)]
    [r] = match_rows([fx()], [team(10, 2.345), team(20, 0.5)], men, 1)
    assert (r["home"], r["goals_for"], r["goals_against"], r["xg_for"], r["xg_against"], r["opponent"]) == (True, 3, 1, 2.35, 0.5, "C2")
    assert r["lineup"] == [
        {"uid": 1, "name": "P1", "code": "DC", "min": 90, "sub": False, "g": 1, "a": 0, "r": 7.1},
        {"uid": 2, "name": "P2", "code": "DC", "min": 90, "sub": True, "g": 1, "a": 0, "r": None}]


def test_away_match_is_turned_around():
    [r] = match_rows([fx(home=2, away=1)], [team(20, 0.5, 20, 10), team(10, 2.0, 20, 10)], [], 1)
    assert (r["home"], r["goals_for"], r["goals_against"], r["xg_for"], r["opponent_team_id"]) == (False, 1, 3, 2.0, 20)


def test_friendlies_unplayed_and_youth_are_skipped():
    assert match_rows([fx(comp=131), fx(played=False), fx(home_slot=1), fx(home=3)], [], [], 1) == []


def test_an_incomplete_lineup_never_overwrites_the_stored_one():
    calls = []
    db = NS(insert=lambda table, rows, upsert: calls.append((table, rows, upsert)))
    full = {"date": "a", "lineup": [{"sub": False}] * 11}
    write_matches(db, "s", [full, {"date": "b", "lineup": [{"sub": False}] * 6}])
    assert [("lineup" in r, r["date"], r["save_id"]) for _, rows, _ in calls for r in rows] == [(True, "a", "s"), (False, "b", "s")]
    assert all(u for _, _, u in calls)
