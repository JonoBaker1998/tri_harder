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
