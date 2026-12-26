"""Tests voor wedstrijden, blessures en schorsingen. Draaien zoals test_competitions.py."""

from datetime import date
from types import SimpleNamespace as NS

from fm_sync import bans, injuries, next_fixtures, promises

TODAY = date(2030, 1, 16)


def fx(day, home=1, away=2, played=False, home_slot=0):
    return NS(date=day, played=played, competition_id=7, home_club_uid=home, home_team_slot=home_slot, home_club_name=f"C{home}",
              away_club_uid=away, away_team_slot=0, away_club_name=f"C{away}")


def test_fixtures_are_sorted_own_first_team_and_unique():
    rows = [fx(date(2030, 1, 20), 3, 1), fx(TODAY), fx(TODAY), fx(date(2030, 1, 12)), fx(date(2030, 1, 18), 4, 5),
            fx(date(2030, 1, 17), home_slot=1), fx(TODAY, played=True, away=9), fx(None)]
    assert next_fixtures(rows, 1, TODAY) == [
        {"date": "2030-01-16", "competition_id": 7, "home": True, "opponent": "C2"},
        {"date": "2030-01-20", "competition_id": 7, "home": False, "opponent": "C3"},
    ]


def test_only_open_injuries_of_own_players():
    r = lambda uid, day, kind="typed": NS(player_uid=uid, date=day, type_name="knee", kind=NS(value=kind))  # noqa: E731
    rows = [r(1, date(2030, 2, 1)), r(1, date(2030, 1, 20)), r(2, date(2030, 1, 10)), r(9, date(2030, 2, 1)), r(3, date(2030, 1, 30), "history"), r(3, None)]
    assert injuries(rows, {1, 2, 3}, TODAY) == [{"uid": 1, "back": "2030-02-01", "type": "knee"}]


def test_bans_of_own_players():
    rows = [NS(player_uid=1, scope=NS(value="competition"), competition_id=7), NS(player_uid=9, scope=NS(value="nation"), competition_id=None)]
    assert bans(rows, {1}) == [{"uid": 1, "scope": "competition", "competition_id": 7}]


def test_promises_of_own_players():
    r = lambda uid, label, raw: NS(player_uid=uid, kind=NS(label=NS(name=label, value=raw if label != "UNKNOWN" else -1), raw=raw), deadline=date(2030, 9, 3))  # noqa: E731
    rows = [r(1, "PLAYING_TIME", 1), r(2, "UNKNOWN", 25), r(9, "PLAYING_TIME", 1)]
    assert promises(rows, {1, 2}) == [{"uid": 1, "kind": "PLAYING_TIME", "due": "2030-09-03"}, {"uid": 2, "kind": "25", "due": "2030-09-03"}]
