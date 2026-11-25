from pathlib import Path

from tri.importers import import_file, simplify

FIX = Path(__file__).parent / "fixtures"


def test_import_gpx():
    a = import_file(FIX / "run.gpx")
    assert a.sport == "run"
    assert a.source == "file"
    assert a.name == "Morning Run & Coffee"
    # 0.009 deg latitude ~ 1000.8 m
    assert abs(a.distance_m - 1000.8) / 1000.8 < 0.05
    assert a.duration_s == 320
    assert len(a.polyline) >= 2
    assert a.avg_hr is None


def test_import_idempotent():
    assert import_file(FIX / "run.gpx").id == import_file(FIX / "run.gpx").id


def test_simplify_keeps_ends():
    pts = [[i, i] for i in range(2000)]
    out = simplify(pts, 500)
    assert len(out) <= 500
    assert out[0] == [0, 0] and out[-1] == [1999, 1999]
