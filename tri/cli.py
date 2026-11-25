"""Command line: python -m tri <command>."""
from __future__ import annotations

import argparse
import os
import sys

from .model import Race
from .store import Store


def cmd_seed(args, store: Store) -> int:
    if store.races():
        print("races.json already exists; leaving it alone")
        return 0
    store.save_races([Race(
        id="costa-navarino-703-2027", name="IRONMAN 70.3 Costa Navarino", date="2027-10-24",
        location="Costa Navarino, Messinia, Greece", distance="70.3", priority="A",
        url="",
        notes="2026 edition was 25 Oct 2026; 2027 date estimated — confirm.", date_confirmed=False,
    )])
    print("Seeded races.json")
    return 0


def cmd_import(args, store: Store) -> int:
    from .importers import import_file

    for f in args.files:
        a = import_file(f)
        store.save_activity(a)
        print(f"Imported {f} -> {a.id} ({a.sport}, {a.start[:10]})")
    return 0


def cmd_summary(args, store: Store) -> int:
    import json
    from datetime import date

    from .metrics import week_summary
    from .weeks import iso_week, previous_week

    today = date.fromisoformat(args.today) if args.today else date.today()
    last = args.week or previous_week(iso_week(today))
    weeks = [last]
    for _ in range(args.weeks - 1):
        weeks.insert(0, previous_week(weeks[0]))
    print(json.dumps([week_summary(store, w, today) for w in weeks], indent=1, ensure_ascii=False))
    return 0


def sync_since(store: Store, today) -> "date":
    from datetime import date, timedelta

    last = store.settings().get("last_sync")
    if last:
        return date.fromisoformat(last[:10]) - timedelta(days=2)
    return today - timedelta(days=84)


def cmd_sync(args, store: Store) -> int:
    from datetime import date

    from . import garmin

    today = date.fromisoformat(args.today) if args.today else date.today()
    since = date.fromisoformat(args.since) if args.since else sync_since(store, today)
    n = garmin.sync(store, since, today=today)
    print(f"Synced {n} activities from Garmin since {since}")
    return 0


def cmd_serve(args, store: Store) -> int:
    from datetime import date
    from pathlib import Path

    from . import garmin
    from .server import make_server

    static = Path(args.static)
    if not (static / "index.html").exists():
        print(f"Note: {static}/index.html not found — run `npm run build` in web/ first (API still works).")
    srv = make_server(store, args.port, static, sync=lambda: garmin.sync(store, sync_since(store, date.today())))
    print(f"tri_harder running at http://localhost:{srv.server_address[1]}  (Ctrl+C to stop)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


def cmd_publish(args, store: Store) -> int:
    import getpass
    import json
    from datetime import date
    from pathlib import Path

    from .bundle import build_bundle
    from .publish import encrypt

    if args.fixture:
        data, passphrase = {"hello": "world"}, "test-pass"
    else:
        passphrase = os.environ.get("TRI_PASSPHRASE") or getpass.getpass("Passphrase for the published data: ")
        if not passphrase:
            raise SystemExit("A passphrase is required (set TRI_PASSPHRASE or type one).")
        data = build_bundle(store, date.today(), privacy_m=args.privacy_m)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(encrypt(json.dumps(data, ensure_ascii=False).encode("utf-8"), passphrase))
    print(f"Wrote encrypted data to {out} ({out.stat().st_size // 1024} KB)")
    return 0


def cmd_check(args, store: Store) -> int:
    from .check import validate

    errors = validate(store)
    for e in errors:
        print("ERROR", e)
    print("OK — proposals are valid" if not errors else f"{len(errors)} problem(s) found")
    return 1 if errors else 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m tri", description="tri_harder training data tools")
    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("seed", help="create starter races.json").set_defaults(func=cmd_seed)
    imp = sub.add_parser("import", help="import .gpx/.fit files")
    imp.add_argument("files", nargs="+")
    imp.set_defaults(func=cmd_import)
    sm = sub.add_parser("summary", help="print compact JSON of a training week (for Claude commands)")
    sm.add_argument("--week", help="ISO week, e.g. 2026-W48 (default: last completed week)")
    sm.add_argument("--weeks", type=int, default=1, help="how many weeks ending at --week")
    sm.add_argument("--today", help=argparse.SUPPRESS)
    sm.set_defaults(func=cmd_summary)
    sy = sub.add_parser("sync", help="pull activities from Garmin Connect")
    sy.add_argument("--since", help="YYYY-MM-DD (default: last sync - 2 days, or 12 weeks)")
    sy.add_argument("--today", help=argparse.SUPPRESS)
    sy.set_defaults(func=cmd_sync)
    sv = sub.add_parser("serve", help="run the app locally")
    sv.add_argument("--port", type=int, default=8787)
    sv.add_argument("--static", default="web/dist")
    sv.set_defaults(func=cmd_serve)
    pb = sub.add_parser("publish", help="write encrypted data for GitHub Pages")
    pb.add_argument("--out", default="public/data.enc")
    pb.add_argument("--privacy-m", type=float, default=300, help="trim track ends within this many metres of a home base")
    pb.add_argument("--fixture", action="store_true", help=argparse.SUPPRESS)
    pb.set_defaults(func=cmd_publish)
    sub.add_parser("check", help="validate proposal files written by Claude").set_defaults(func=cmd_check)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv if argv is not None else sys.argv[1:])
    return args.func(args, Store.default())
