from datetime import date

import pytest

from tri.bundle import build_bundle, trim_privacy
from tri.model import Activity
from tri.publish import decrypt, encrypt
from tri.store import Store


@pytest.fixture(autouse=True)
def fast_kdf(monkeypatch):
    import tri.publish
    monkeypatch.setattr(tri.publish, "ITERATIONS", 1000)



def test_encrypt_roundtrip():
    blob = encrypt(b'{"a":1}', "pass")
    assert blob[:4] == b"TRI1" and len(blob) > 4 + 16 + 12 + 16
    assert decrypt(blob, "pass") == b'{"a":1}'
    assert encrypt(b"x", "pass") != encrypt(b"x", "pass")  # random salt/iv


def test_wrong_passphrase_raises():
    with pytest.raises(ValueError):
        decrypt(encrypt(b"x", "right"), "wrong")


def test_bundle_empty_store(tmp_path):
    b = build_bundle(Store(tmp_path), date(2026, 11, 25))
    assert b["metrics"]["on_track"]["status"] == "unknown"
    assert b["activities"] == [] and b["races"] == [] and b["plan"]["sessions"] == []
    assert len(b["metrics"]["weeks"]) == 20


def test_bundle_hides_secrets(tmp_path):
    st = Store(tmp_path)
    st.save_settings({"max_hr": 190, "secret_strava": "x"})
    assert build_bundle(st, date(2026, 11, 25))["settings"] == {"max_hr": 190}


def test_privacy_trim():
    home = [{"name": "Home", "lat": 51.5, "lon": -0.12}]
    # points every ~111 m north of home, then back
    out_pts = [[51.5 + i * 0.001, -0.12] for i in range(10)]
    track = out_pts + out_pts[::-1]
    trimmed = trim_privacy(track, home, 300)
    assert trimmed[0] == [51.503, -0.12] and trimmed[-1] == [51.503, -0.12]


def test_bundle_applies_privacy(tmp_path):
    st = Store(tmp_path)
    st.save_settings({"home_bases": [{"name": "Home", "lat": 51.5, "lon": -0.12}]})
    st.save_activity(Activity("a", "garmin", "run", "r", "2026-11-24T07:00:00+00:00", 600,
                              polyline=[[51.5 + i * 0.001, -0.12] for i in range(10)]))
    assert build_bundle(st, date(2026, 11, 25), privacy_m=300)["activities"][0]["polyline"][0] == [51.503, -0.12]
    assert build_bundle(st, date(2026, 11, 25))["activities"][0]["polyline"][0] == [51.5, -0.12]
