#!/usr/bin/env python3
"""Generate REVIEW-ONLY Duel game catalog SQL from trusted iScored legends.json.

Reads champions[].game_id and champions[].game. All games remain INELIGIBLE
until operator explicitly enables them. No connection, database write or push.
"""
import json
import re
import sys
from pathlib import Path

def sql_quote(value):
    return "'" + value.replace("'", "''") + "'"

def build(data):
    if not isinstance(data, dict) or not isinstance(data.get("champions"), list):
        raise ValueError("Expected legends.json champions list")
    games = {}
    for entry in data["champions"]:
        if not isinstance(entry, dict):
            continue
        raw_id, raw_name = entry.get("game_id"), entry.get("game")
        if not isinstance(raw_id, (str, int)) or not re.fullmatch(r"[1-9][0-9]{0,17}", str(raw_id)):
            continue
        if not isinstance(raw_name, str):
            continue
        name = raw_name.strip()
        if not name or len(name) > 160 or any(ord(c) < 32 for c in name):
            continue
        gid = int(raw_id)
        if gid in games and games[gid] != name:
            raise ValueError(f"Conflicting names for game_id {gid}")
        games[gid] = name
    if not games:
        raise ValueError("No valid game IDs found; refusing empty catalog")
    rows = ",\n".join(f"  ({gid}, {sql_quote(games[gid])}, false)" for gid in sorted(games))
    return ("-- REVIEW ONLY; generated from trusted legends.json champions.\n"
            "-- Every game is DISABLED for Duel selection by default.\n"
            "-- Requires reviewed public.arcade_duel_game_catalog schema.\n"
            "insert into public.arcade_duel_game_catalog(game_id,game_name,eligible) values\n"
            + rows + "\n"
            "on conflict (game_id) do update set game_name=excluded.game_name;\n"
            "-- IMPORTANT: Existing eligible flags are preserved on refresh.\n")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/build_duel_game_catalog_sql.py legends.json")
    print(build(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))), end="")
