from datetime import date

from tri.weeks import iso_week, next_week, previous_week, week_bounds


def test_iso_week_edges():
    assert iso_week(date(2026, 12, 31)) == "2026-W53"
    assert week_bounds("2026-W53") == (date(2026, 12, 28), date(2027, 1, 3))
    assert next_week("2026-W53") == "2027-W01"
    assert previous_week("2027-W01") == "2026-W53"


def test_iso_week_normal():
    assert iso_week(date(2026, 11, 25)) == "2026-W48"
    assert week_bounds("2026-W48") == (date(2026, 11, 23), date(2026, 11, 29))
