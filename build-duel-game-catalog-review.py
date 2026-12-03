#!/usr/bin/env python3
"""Build a REVIEW-ONLY Duel game catalog seed from existing monthly snapshots.

No network access, Supabase credentials, SQL execution or production writes.
This is not proof that a game is still present in the current iScored API.
"""
import argparse
import json
from pathlib import Path

def sql_literal(value):
    return "'" + value.replace("'", "''") + "'"

def build(catalog, pool):
    games = catalog.get("games")
    if not isinstance(games, dict):
        raise ValueError("Expected monthly-game-catalog.json games object")
    excluded = {str(x) for x in pool.get("excluded_game_ids", [])}
    rows = []
    for key, name in games.items():
        if not str(key).isdigit() or int(key) <= 1 or int(key) > 9223372036854775807:
            continue  # Exclude known test game ID 1 and malformed IDs.
        if str(key) in excluded or not isinstance(name, str):
            continue
        name = name.strip()
        if not name or len(name) > 160:
            continue
        rows.append((int(key), name))
    rows.sort(key=lambda x: x[0])
    if len({game_id for game_id, _ in rows}) != len(rows):
        raise ValueError("Duplicate numeric iScored game ID")
    return rows

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", default="monthly-game-catalog.json")
    parser.add_argument("--pool", default="monthly-game-pool.json")
    parser.add_argument("--output", default="duel-game-catalog-review.sql")
    args = parser.parse_args()
    rows = build(json.loads(Path(args.catalog).read_text(encoding="utf-8")),
                 json.loads(Path(args.pool).read_text(encoding="utf-8")))
    lines = [
        "-- REVIEW ONLY: derived from monthly-game-catalog.json and monthly-game-pool.json.",
        "-- Snapshot IDs/names are not independently validated against current iScored API.",
        "-- Eligible is FALSE for every row; operator must verify real game IDs first.",
        "-- Run only in an authorized staging transaction; never auto-deploy.",
        "begin;",
    ]
    for game_id, name in rows:
        lines.append(
            "insert into public.arcade_duel_game_catalog(game_id,game_name,eligible) "
            f"values({game_id},{sql_literal(name)},false) "
            "on conflict(game_id) do update set game_name=excluded.game_name,eligible=false;"
        )
    lines.append("rollback; -- deliberate: preview only")
    Path(args.output).write_text("\n".join(lines)+"\n", encoding="utf-8")
    print(f"Prepared {len(rows)} candidate games; all ineligible; rollback-only SQL: {args.output}")

if __name__ == "__main__":
    main()
