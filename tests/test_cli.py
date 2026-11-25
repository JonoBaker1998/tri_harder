from pathlib import Path

from tri.cli import main
from tri.store import Store

FIX = Path(__file__).parent / "fixtures"


def test_seed_writes_costa_navarino(tmp_path, monkeypatch):
    monkeypatch.setenv("TRI_DATA", str(tmp_path))
    main(["seed"])
    races = Store(tmp_path).races()
    assert len(races) == 1
    r = races[0]
    assert (r.name, r.date, r.priority, r.date_confirmed) == ("IRONMAN 70.3 Costa Navarino", "2027-10-24", "A", False)
    main(["seed"])  # does not duplicate or overwrite
    assert len(Store(tmp_path).races()) == 1


def test_import_command(tmp_path, monkeypatch):
    monkeypatch.setenv("TRI_DATA", str(tmp_path))
    main(["import", str(FIX / "run.gpx")])
    assert len(Store(tmp_path).activities()) == 1


def test_summary_command_prints_json(tmp_path, monkeypatch, capsys):
    import json

    monkeypatch.setenv("TRI_DATA", str(tmp_path))
    main(["summary", "--week", "2026-W48"])
    out = json.loads(capsys.readouterr().out)
    assert out[0]["week"] == "2026-W48"
    assert out[0]["on_track"]["status"] == "unknown"


def test_sync_default_since(tmp_path, monkeypatch):
    from datetime import date

    import tri.garmin as g
    seen = {}
    monkeypatch.setenv("TRI_DATA", str(tmp_path))
    monkeypatch.setattr(g, "sync", lambda store, since, **k: seen.setdefault("since", since) and 0)
    main(["sync", "--today", "2026-11-25"])
    assert seen["since"] == date(2026, 9, 2)  # 84 days back on first run
    Store(tmp_path).save_settings({"last_sync": "2026-11-20T10:00:00"})
    seen.clear()
    main(["sync", "--today", "2026-11-25"])
    assert seen["since"] == date(2026, 11, 18)  # last sync minus 2 days


def test_publish_command_writes_encrypted(tmp_path, monkeypatch):
    import json

    import tri.publish
    monkeypatch.setattr(tri.publish, "ITERATIONS", 1000)
    monkeypatch.setenv("TRI_DATA", str(tmp_path / "data"))
    monkeypatch.setenv("TRI_PASSPHRASE", "pw")
    out = tmp_path / "data.enc"
    main(["publish", "--out", str(out)])
    bundle = json.loads(tri.publish.decrypt(out.read_bytes(), "pw"))
    assert "metrics" in bundle


def test_publish_requires_passphrase(tmp_path, monkeypatch):
    import pytest

    monkeypatch.setenv("TRI_DATA", str(tmp_path))
    monkeypatch.setenv("TRI_PASSPHRASE", "")
    monkeypatch.setattr("getpass.getpass", lambda *a: "")
    with pytest.raises(SystemExit):
        main(["publish", "--out", str(tmp_path / "x.enc")])
