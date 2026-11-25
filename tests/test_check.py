from tri.check import validate
from tri.model import Proposal
from tri.store import Store

GOOD_SESSION = {"id": "w49-run1", "date": "2026-12-01", "sport": "run", "type": "easy", "title": "Easy run",
                "duration_min": 45, "distance_km": None, "intensity": 2, "description": ""}


def test_valid_proposals_pass(tmp_path):
    st = Store(tmp_path)
    st.save_proposals("2026-W49", [Proposal("p1", "c", "replace_week", None,
                                            {"week": "2026-W49", "sessions": [GOOD_SESSION]}, "r")])
    assert validate(st) == []


def test_bad_sport_kind_and_week_flagged(tmp_path):
    st = Store(tmp_path)
    bad = {**GOOD_SESSION, "sport": "rowing", "date": "2026-12-09"}
    st.save_proposals("2026-W49", [
        Proposal("p1", "c", "replace_week", None, {"week": "2026-W49", "sessions": [bad]}, "r"),
        Proposal("p2", "c", "explode", None, {}, "r"),
        Proposal("p3", "c", "modify", None, {"duration_min": 3}, "r"),
    ])
    errors = " | ".join(validate(st))
    assert "rowing" in errors
    assert "outside 2026-W49" in errors
    assert "explode" in errors
    assert "p3" in errors and "target" in errors


def test_duplicate_ids_flagged(tmp_path):
    st = Store(tmp_path)
    st.save_proposals("2026-W49", [Proposal("p1", "c", "remove", "x", {}, "r"), Proposal("p1", "c", "remove", "y", {}, "r")])
    assert any("duplicate" in e for e in validate(st))
