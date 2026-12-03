#!/usr/bin/env python3
"""Compare Duel candidate game IDs to the iScored public SCORE feed (read-only).

IMPORTANT: getAllScores is a scores feed, not guaranteed complete game inventory.
A match is supporting evidence; absence is NOT proof a game is invalid.
No database writes, secrets, or raw score/player data in the output.
"""
import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

DEFAULT_URL = "https://www.iScored.info/api/G1LGAMESH/getAllScores"

def compare(catalog, pool, raw):
    if not isinstance(raw, dict) or not isinstance(raw.get("scores"), list):
        raise ValueError("Expected iScored scores array")
    names_by_id = {}
    for row in raw["scores"]:
        if not isinstance(row, dict):
            continue
        gid, name = row.get("game"), row.get("gameName")
        if gid is None or isinstance(gid, bool) or not str(gid).isdigit() or not isinstance(name, str):
            continue
        name = name.strip()
        if name:
            names_by_id.setdefault(str(int(gid)), set()).add(name)
    excluded = {str(int(x)) for x in pool.get("excluded_game_ids", []) if str(x).isdigit()}
    results = []
    for key, name in catalog.get("games", {}).items():
        if not str(key).isdigit() or int(key) <= 1 or str(int(key)) in excluded:
            continue
        if not isinstance(name, str) or not name.strip():
            continue
        observed = sorted(names_by_id.get(str(int(key)), []))
        results.append({
            "game_id": str(int(key)),
            "catalog_name": name,
            "seen_in_score_feed": bool(observed),
            "name_matches_casefold": any(n.casefold() == name.strip().casefold() for n in observed),
            "observed_names": observed,
        })
    results.sort(key=lambda x: int(x["game_id"]))
    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "source": "iScored getAllScores public read API",
        "warning": "A score-feed match does not independently establish current game eligibility; absence is inconclusive.",
        "candidates": len(results),
        "seen_in_score_feed": sum(r["seen_in_score_feed"] for r in results),
        "unseen_in_score_feed": sum(not r["seen_in_score_feed"] for r in results),
        "name_disagreements": sum(r["seen_in_score_feed"] and not r["name_matches_casefold"] for r in results),
        "games": results,
    }

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", default="monthly-game-catalog.json")
    parser.add_argument("--pool", default="monthly-game-pool.json")
    parser.add_argument("--feed-json", help="Optional local JSON fixture instead of network request")
    parser.add_argument("--output", default="duel-game-feed-comparison-review.json")
    args = parser.parse_args()
    catalog = json.loads(Path(args.catalog).read_text(encoding="utf-8"))
    pool = json.loads(Path(args.pool).read_text(encoding="utf-8"))
    if args.feed_json:
        raw = json.loads(Path(args.feed_json).read_text(encoding="utf-8"))
    else:
        req = Request(os.environ.get("ISCORED_READ_URL", DEFAULT_URL),
                      headers={"User-Agent": "BigDaddysArcadeDuelCatalogReview/1.0",
                               "Accept": "application/json"})
        with urlopen(req, timeout=25) as response:
            if response.status != 200:
                raise RuntimeError(f"iScored HTTP {response.status}")
            raw = json.load(response)
    report = compare(catalog, pool, raw)
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                                 encoding="utf-8")
    print(f"Compared {report['candidates']} candidates: "
          f"{report['seen_in_score_feed']} seen, "
          f"{report['unseen_in_score_feed']} not seen, "
          f"{report['name_disagreements']} naming disagreements")
    print("No game eligibility was enabled; no database changes.")

if __name__ == "__main__":
    main()
