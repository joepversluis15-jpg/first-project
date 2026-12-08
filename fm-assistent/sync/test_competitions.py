"""Tests voor het kiezen van competities. Draaien: uv run --with pytest --with fmsave==0.18.0 --with httpx --with python-dotenv pytest -q"""

from types import SimpleNamespace as NS

from fm_sync import pick_competitions

NATION = 1


def club(uid, nation=NATION):
    return NS(uid=uid, short_name=f"C{uid:02d}", nation_id=nation, gender=NS(raw=0))


CLUBS = {uid: club(uid) for uid in range(1, 60)}


def row(pos, uid, played=0, won=0, drawn=0, lost=0, gf=0, ga=0, pts=0):
    return NS(position=pos, club_uid=uid, played=played, won=won, drawn=drawn, lost=lost,
              goals_for=gf, goals_against=ga, points=pts)


def table(comp, uids):
    return NS(competition_id=comp, rows=tuple(row(i + 1, u, played=2, pts=3) for i, u in enumerate(uids)))


def fixture(comp, season, home, away, hg=None, ag=None):
    return NS(competition_id=comp, season_start_year=season, home_club_uid=home, away_club_uid=away,
              home_team_slot=0, away_team_slot=0, played=hg is not None, home_goals=hg, away_goals=ag)


def round_robin(comp, season, uids):
    return [fixture(comp, season, uids[i], uids[i + 1]) for i in range(0, len(uids) - 1, 2)] + [
        fixture(comp, season, uids[i + 1], uids[i + 2]) for i in range(0, len(uids) - 2, 2)
    ]


def test_duplicate_table_keeps_one_matching_current_season():
    current = list(range(1, 21))
    stale = list(range(1, 19)) + [40]  # 19 clubs, één die er niet meer in zit
    fixtures = round_robin(21, 2027, current)
    comps = pick_competitions([table(21, current), table(21, stale)], fixtures, CLUBS, NATION, managed_uid=1)
    assert [c["competition_id"] for c in comps] == [21]
    assert {r["club_uid"] for r in comps[0]["standings"]} == set(current)


def test_preseason_without_tables_uses_new_season_fixtures():
    pl = list(range(1, 21))
    champ = list(range(21, 45))
    fixtures = round_robin(8, 2027, list(range(1, 25))) + round_robin(7, 2028, pl) + round_robin(8, 2028, champ)
    comps = pick_competitions([], fixtures, CLUBS, NATION, managed_uid=1)
    by_id = {c["competition_id"]: c for c in comps}
    assert set(by_id) == {7, 8}
    assert {r["club_uid"] for r in by_id[7]["standings"]} == set(pl)
    assert all(r["played"] == 0 and r["points"] == 0 for r in by_id[7]["standings"])
    assert sorted(r["position"] for r in by_id[7]["standings"]) == list(range(1, 21))


def test_standings_from_played_fixtures_when_table_missing():
    uids = list(range(1, 19))
    fixtures = round_robin(7, 2028, uids)
    fixtures[0] = fixture(7, 2028, 1, 2, 3, 1)
    comps = pick_competitions([], fixtures, CLUBS, NATION, managed_uid=1)
    st = {r["club_uid"]: r for r in comps[0]["standings"]}
    assert st[1]["points"] == 3 and st[1]["position"] == 1 and st[1]["goals_for"] == 3
    assert st[2]["lost"] == 1 and st[2]["played"] == 1


def test_without_fixtures_falls_back_to_tables():
    uids = list(range(1, 21))
    comps = pick_competitions([table(7, uids)], [], CLUBS, NATION, managed_uid=1)
    assert [c["competition_id"] for c in comps] == [7]


def test_foreign_or_small_leagues_skipped():
    foreign = {uid: club(uid, nation=2) for uid in range(100, 120)}
    clubs = {**CLUBS, **foreign}
    comps = pick_competitions([table(5, list(range(100, 120))), table(6, list(range(1, 7)))], [], clubs, NATION, managed_uid=1)
    assert comps == []
