"""Tests voor de geschiedenis-momentopname. Draaien zoals test_competitions.py."""

from fm_sync import own_history_rows

OWN, OTHER = 10, 20


def player(uid, club, parent=None, attrs=True):
    return {
        "uid": uid, "name": f"P{uid}", "club_uid": club, "club_name": f"C{club}", "loan_parent_club_uid": parent,
        "age": 21, "ca": 120, "pa": 150, "attributes": {"pace": 14} if attrs else None,
    }


def data(players, day="2027-08-15"):
    return {"save": {"managed_club_uid": OWN, "in_game_date": day}, "players": players}


def test_alleen_eigen_en_verhuurde_spelers():
    rows = own_history_rows("s", data([
        player(1, OWN),            # eigen speler
        player(2, OTHER, OWN),     # door jou verhuurd
        player(3, OTHER),          # andere club: niet
        player(4, OWN, attrs=False),  # zonder attributen: niet
    ]))
    assert [r["player_uid"] for r in rows] == [1, 2]
    assert rows[0]["source"] == "save"
    assert rows[0]["in_game_date"] == "2027-08-15"
    assert rows[0]["attributes"] == {"pace": 14}


def test_zonder_datum_niets():
    assert own_history_rows("s", data([player(1, OWN)], day=None)) == []
