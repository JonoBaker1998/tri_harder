"""Command line: python -m tri <command>."""
from __future__ import annotations

import argparse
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


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m tri", description="tri_harder training data tools")
    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("seed", help="create starter races.json").set_defaults(func=cmd_seed)
    imp = sub.add_parser("import", help="import .gpx/.fit files")
    imp.add_argument("files", nargs="+")
    imp.set_defaults(func=cmd_import)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv if argv is not None else sys.argv[1:])
    return args.func(args, Store.default())
