from types import SimpleNamespace as NS

from fm_sync import season_totals, tactic_rows

coded = lambda raw: NS(raw=raw, label=None)  # noqa: E731


def slot(n, ip, ip_mask, idx, oop, oop_mask, ip_role=None, oop_role=None):
    return NS(number=n, in_possession_positions=(coded(ip),), in_possession_mask=ip_mask,
              out_of_possession_positions=(coded(oop),), out_of_possession_mask=oop_mask,
              in_possession_role=ip_role, out_of_possession_role=oop_role,
              unknown={"out_of_possession_position_index": idx})


def tactic(slots, team_slot=0, club=1):
    return NS(club_uid=club, team_slot=team_slot, index=0, name="T", slots=slots,
              mentality=NS(raw=6, label=NS(name="ATTACKING")))


def test_position_without_ball_follows_the_index():
    # ML heeft index 1: zijn plek zonder bal (WBL) staat bij slot 1, niet bij zichzelf.
    t = tactic([slot(0, 9, 512, 1, 7, 128, oop_role="Defensive Midfielder"), slot(1, 7, 128, 0, 6, 64, "Defensive Midfielder")])
    [row] = tactic_rows([t], 1)
    assert row["mentality"] == "ATTACKING"
    ml, dm = row["slots"]
    assert (ml["ip"], ml["oop"], ml["oop_role"]) == ("ML", "WBL", None)
    assert (dm["ip"], dm["oop"], dm["ip_role"], dm["oop_role"]) == ("DM", "DM", "Defensive Midfielder", "Defensive Midfielder")


def test_side_of_central_positions():
    t = tactic([slot(0, 4, 1048592, 0, 4, 1048592), slot(1, 4, 16, 1, 4, 16), slot(2, 4, 2097168, 2, 4, 2097168)])
    assert [s["ip_side"] for s in tactic_rows([t], 1)[0]["slots"]] == ["L", "C", "R"]


def test_other_teams_are_skipped():
    s = [slot(0, 0, 1, 0, 0, 1)]
    assert tactic_rows([tactic(s, team_slot=1), tactic(s, club=2)], 1) == []


def test_season_totals_skip_friendlies_and_double_counts_and_weigh_the_rating():
    base = dict(club_uid=1, team_slot=0, starts=1, substitute_appearances=0, goals=1, assists=0, expected_goals=0.5,
                non_penalty_expected_goals=0.5, expected_assists=0.1, clean_sheets=0, goals_allowed=0,
                expected_goals_prevented=None, mistakes_leading_to_goal=0)
    rows = [
        NS(player_uid=5, kind=NS(value="non_competitive"), minutes=90, average_rating=9.0, rated_appearances=1, **base),
        NS(player_uid=5, kind=NS(value="league"), minutes=90, average_rating=7.0, rated_appearances=3, **base),
        NS(player_uid=5, kind=NS(value="overall"), minutes=135, average_rating=6.75, rated_appearances=4, **base),
        NS(player_uid=5, kind=NS(value="calendar_year_overall"), minutes=900, average_rating=8.0, rated_appearances=10, **base),
        NS(player_uid=5, kind=NS(value="cup"), minutes=45, average_rating=6.0, rated_appearances=1, **base),
    ]
    [r] = season_totals(rows, 1)
    assert (r["uid"], r["minutes"], r["goals"], r["xg"]) == (5, 135, 2, 1.0)
    assert r["rating"] == 6.75
