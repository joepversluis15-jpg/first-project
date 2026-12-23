"""Tests voor uploaden zonder dat twee syncs elkaar in de weg zitten. Draaien zoals test_competitions.py."""

import threading
import time

import pytest

import fm_sync


class FakeDb:
    """Houdt rijen per tabel bij, met dezelfde opruimregel als Supabase."""

    def __init__(self, lose=None):
        self.rows, self.updates, self.lose = {}, [], lose

    def insert(self, table, rows, upsert=False):
        time.sleep(0.01)
        if table != self.lose:
            self.rows.setdefault(table, []).extend(rows)

    def count(self, table, sync_id):
        return sum(r["sync_id"] == sync_id for r in self.rows.get(table, []))

    def update(self, table, match, values):
        self.updates.append((table, values))

    def delete_other_syncs(self, table, save_id, keep):
        self.rows[table] = [r for r in self.rows.get(table, []) if r["sync_id"] == keep]

    @property
    def current(self):
        return next((v["current_sync_id"] for _, v in reversed(self.updates) if "current_sync_id" in v), None)


def data():
    return {
        "save": {"file_name": "a.fm", "managed_club_uid": 1, "in_game_date": None}, "seconds": 1, "state": {},
        "clubs": [{"uid": 1}, {"uid": 2}], "competitions": [{"competition_id": 7}],
        "players": [{"uid": 1, "detailed": True}, {"uid": 2, "detailed": False}],
    }


@pytest.fixture
def save(tmp_path, monkeypatch):
    monkeypatch.setattr(fm_sync, "LOCK", tmp_path / "lock")
    monkeypatch.setattr(fm_sync, "DONE", tmp_path / "done.json")
    reads = []

    def extract(_):
        reads.append(1)
        time.sleep(0.1)
        return data()

    monkeypatch.setattr(fm_sync, "extract", extract)
    path = tmp_path / "a.fm"
    path.write_bytes(b"x")
    return path, reads


def test_two_syncs_at_once_leave_complete_data(save):
    path, reads = save
    db = FakeDb()
    threads = [threading.Thread(target=fm_sync.sync_file, args=(path, db)) for _ in range(2)]
    for t in threads:
        t.start()
        time.sleep(0.03)
    for t in threads:
        t.join()
    assert len(reads) == 1  # de tweede wachtte en zag dat het al gedaan was
    assert [db.count(t, db.current) for t in ("fm_clubs", "fm_competitions", "fm_players", "fm_club_state")] == [2, 1, 2, 1]


def test_sync_again_without_waiting_always_reads(save):
    path, reads = save
    db = FakeDb()
    fm_sync.sync_file(path, db)
    fm_sync.sync_file(path, db)
    assert len(reads) == 2


def test_incomplete_upload_never_becomes_current(save):
    path, _ = save
    db = FakeDb(lose="fm_competitions")
    with pytest.raises(RuntimeError, match="onvolledig"):
        fm_sync.sync_file(path, db)
    assert db.current is None
    assert not fm_sync.DONE.exists()
    with fm_sync.only_one() as waited:  # het slot is ook na een fout weer vrij
        assert waited is False


def test_failed_cleanup_does_not_fail_the_sync(save, monkeypatch):
    path, _ = save
    monkeypatch.setattr(fm_sync.time, "sleep", lambda _: None)
    db, tries = FakeDb(), []

    def timeout(table, save_id, keep):
        tries.append(table)
        raise RuntimeError("statement timeout")

    db.delete_other_syncs = timeout
    fm_sync.sync_file(path, db)
    assert tries.count("fm_players") == 3
    assert db.updates[-1][1]["ok"] is True
