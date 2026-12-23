"""Tests voor het verborgen groeiplafond. Draaien zoals test_competitions.py."""

import fm_sync


def test_only_trusted_when_it_looks_like_a_ceiling():
    good = {1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 0}
    assert fm_sync.trusted(good) == good
    assert fm_sync.trusted({**good, 7: 88}) == {}  # veld verschoven na een update
    assert fm_sync.trusted({1: 0, 2: 0}) == {}
    assert fm_sync.trusted({}) == {}


def test_reading_goes_on_without_the_field(monkeypatch):
    class Changed:
        def decode(self, game_db, offset):
            return (type("P", (), {"uid": 1}),)

    monkeypatch.setattr(fm_sync.fmsave_players, "PlayerDecoder", Changed)
    original = Changed.decode
    with fm_sync.growth_tiers() as tiers:
        assert Changed().decode(b"", 0)[0].uid == 1
    assert tiers == {} and Changed.decode is original

    monkeypatch.delattr(fm_sync.fmsave_players, "PlayerDecoder")
    with fm_sync.growth_tiers() as tiers:
        pass
    assert tiers == {}
