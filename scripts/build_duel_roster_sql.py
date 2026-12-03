#!/usr/bin/env python3
"""Build a REVIEW-ONLY Duel roster SQL snapshot from trusted legends.json.
No network access, database connections, secrets, or automatic deployment.
Usage: python3 scripts/build_duel_roster_sql.py legends.json > /tmp/duel-roster-review.sql
"""
import json
import pathlib
import re
import sys

HANDLE = re.compile(r"[A-Z0-9 ]{1,24}\Z")

def extract_handles(payload):
    standings = payload.get("standings")
    if not isinstance(standings, list):
        raise ValueError("legends.json must contain a standings array")
    if not standings:
        raise ValueError("Refusing empty standings roster")
    handles = set()
    for row in standings:
        raw = row.get("player") if isinstance(row, dict) else None
        if not isinstance(raw, str) or not HANDLE.fullmatch(raw) or raw != raw.strip():
            raise ValueError("Invalid iScored handle in standings")
        handles.add(raw)
    return sorted(handles)

def render_sql(handles):
    if not handles:
        raise ValueError("Refusing empty roster")
    # Literal values are constrained to uppercase alphanumerics and spaces.
    values = ",\n".join("  ('" + handle + "')" for handle in handles)
    return ("-- REVIEW ONLY: manually inspect before operator-authorized execution.\n"
            "-- Source: iScored public standings in legends.json; no device data.\n"
            "-- Upsert only. Never delete absent players automatically.\n"
            "begin;\n"
            "insert into public.arcade_duel_player_roster(iscored_handle) values\n"
            + values + "\n"
            "on conflict(iscored_handle) do update set synced_at=now();\n"
            "commit;\n")

def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: build_duel_roster_sql.py path/to/legends.json")
    data = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    sys.stdout.write(render_sql(extract_handles(data)))

if __name__ == "__main__":
    main()
