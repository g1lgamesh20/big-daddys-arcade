#!/usr/bin/env python3
"""Read-only comparison of current scoreboard and iScored game rules.

Never writes application state, generates awards, changes eligibility, or sends
notifications. The only optional output is a GitHub Actions job summary.
"""
import argparse
import collections
import json
import os
import re
from pathlib import Path
from urllib.request import Request, urlopen

from sync_iscored_game_scoring import URL, normalize, numeric_rank_key, time_display
from update_legends import build, URL as SCORES_URL

ROOT = Path(__file__).resolve().parents[1]


def read_url(url):
    with urlopen(Request(url, headers={"User-Agent": "BigDaddysArcadeLegends/1.7", "Accept": "application/json"}), timeout=45) as response:
        return json.load(response)


def tags_for(row):
    value = row.get("tags")
    if value is None or value == "":
        return []
    if isinstance(value, str):
        value = json.loads(value)
    if not isinstance(value, list) or not all(isinstance(t, str) and t.strip() and len(t) <= 100 for t in value):
        raise ValueError("Unexpected game tags")
    return sorted(set(t.strip() for t in value))


def audit(room, flat, catalog, prior, minimum=300, tags_available=True):
    rules = normalize(room)["games"]
    if len(rules) < minimum or len(rules) < len(prior) * .95:
        raise ValueError("Suspiciously small room inventory")
    if any(str(row.get("RoomID")) != "1118" or not re.fullmatch(r"[0-9]{1,12}", str(row["gameID"])) for row in room):
        raise ValueError("Wrong room or malformed game ID")
    if not isinstance(flat, dict) or not isinstance(flat.get("scores"), list) or not flat["scores"]:
        raise ValueError("Empty or invalid approved score snapshot")
    if not isinstance(catalog, dict):
        raise ValueError("Invalid game catalog")
    legacy = build(flat)
    legacy_winners = collections.defaultdict(set)
    for row in legacy["champions"]:
        legacy_winners[row["game_id"]].add((row["player"], row["score"]))
    if not legacy_winners:
        raise ValueError("No valid legacy scores")
    # Compare the exact same input snapshot to avoid confusing live score changes
    # with ranking differences. Never infer win/loss semantics.
    rows_by_game = collections.defaultdict(list)
    for row in flat["scores"]:
        if not isinstance(row, dict):
            continue
        gid = str(row.get("game"))
        name = str(row.get("name") or "").strip().upper()[:48]
        game = str(row.get("gameName") or "").strip()
        score = row.get("score")
        if not name or not game or isinstance(score, bool):
            continue
        try:
            score = int(score)
        except (TypeError, ValueError):
            continue
        if score >= 0:
            rows_by_game[gid].append((name, score))
    if {gid for gid in rows_by_game if rules.get(gid, {}).get("score_type") != "winslosses"} != set(legacy_winners):
        raise ValueError("Audit parser does not match legacy game coverage")
    special = []
    changed = []
    for gid, rule in sorted(rules.items(), key=lambda item: int(item[0])):
        if rule["score_type"] == "points" and not rule["sort_ascending"]:
            continue
        record = {"id": gid, "game": rule["name"], "type": rule["score_type"],
                  "lower_is_better": rule["sort_ascending"]}
        if rule["score_type"] == "winslosses":
            record["status"] = "unverified_win_loss_rule"
        elif not rows_by_game.get(gid):
            record["status"] = "no_approved_numeric_scores"
        else:
            samples = rows_by_game[gid]
            best = min((score for _, score in samples), key=lambda score: numeric_rank_key(score, rule))
            correct = {(player, score) for player, score in samples if score == best}
            old = legacy_winners[gid]
            record["legacy_scores"] = sorted({score for _, score in old})
            record["expected_score"] = best
            record["status"] = "mismatch" if old != correct else "matches"
            if old != correct:
                changed.append(gid)
        special.append(record)
    tag_counts = collections.Counter()
    untagged = []
    for row in room:
        tags = tags_for(row)
        tag_counts.update(tags)
        if not tags:
            untagged.append(str(row["gameID"]))
    return {
        "active_games": len(rules),
        "active_with_approved_numeric_scores": len({gid for gid in rules if gid in rows_by_game and rules[gid]["score_type"] != "winslosses"}),
        "active_without_approved_numeric_scores": len({gid for gid in rules if gid not in rows_by_game or rules[gid]["score_type"] == "winslosses"}),
        "catalog_missing_active": sorted(set(rules) - set(catalog), key=int),
        "catalog_not_in_room": sorted(set(catalog) - set(rules)),
        "score_feed_not_in_room": sorted(set(rows_by_game) - set(rules)),
        "tagged_games": len(rules) - len(untagged) if tags_available else None,
        "untagged_games": len(untagged) if tags_available else None,
        "tag_counts": dict(sorted(tag_counts.items())) if tags_available else None,
        "special_scoring": special,
        "champion_mismatch_ids": changed,
    }


def report_markdown(report):
    # Prevent metadata from being interpreted as Markdown/HTML or workflow commands.
    def safe(value):
        return re.sub(r"[^a-zA-Z0-9 .(),!_'-]", " ", str(value)).replace("_", " ")
    lines = ["# iScored integration audit (read-only)", "",
             "Source: " + safe(report.get("source", "test snapshot")), "",
             "Same approved-score snapshot compared under the current and expected numeric rules. "
             "No application records or awards changed.", "",
             f"- Active room games: {report['active_games']}",
             f"- Active games with approved numeric scores: {report['active_with_approved_numeric_scores']}",
             f"- Active games without approved numeric scores: {report['active_without_approved_numeric_scores']}",
             f"- Active games absent from event catalog: {len(report['catalog_missing_active'])}",
             f"- Catalog IDs absent from room: {len(report['catalog_not_in_room'])}",
             f"- Games with iScored tags: {report['tagged_games'] if report['tagged_games'] is not None else 'not checked in snapshot mode'}",
             f"- Current champion mismatches: {len(report['champion_mismatch_ids'])}", "",
             "| Game | Scoring rule | App best | Expected best | Status |",
             "|---|---|---:|---:|---|"]
    for item in report["special_scoring"]:
        display = (lambda score: time_display(score)[:-1] + f" (stored {score})") if item["id"] == "50333" else (time_display if item["type"] == "time" else str)
        old = ", ".join(display(score) for score in item.get("legacy_scores", [])) or "—"
        expected = display(item["expected_score"]) if "expected_score" in item else "—"
        rule = item["type"] + (" (lower wins)" if item["lower_is_better"] else "")
        lines.append(f"| {safe(item['game'])} | {safe(rule)} | {old} | {expected} | {safe(item['status'])} |")
    lines += ["", "Win/loss semantics are deliberately not inferred. "
              "No numeric score is not proof a game has never had scores. "
              "Catalog gaps and tags are observations, not eligibility decisions.", ""]
    return "\n".join(lines)


def room_from_rules(prior):
    """Reconstruct only the whitelisted fields from the last validated sync."""
    return [dict(gameID=gid, gameName=rule["name"], RoomID=1118,
                 ScoreType=None if rule["score_type"] == "points" else rule["score_type"],
                 SortAscending="ascending" if rule["sort_ascending"] else None)
            for gid, rule in prior.items()]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", type=Path, help="Reuse an approved runner-only score snapshot and synced rules; no network")
    args = parser.parse_args()
    prior = json.loads((ROOT / "iscored-game-scoring.json").read_text())["games"]
    catalog = json.loads((ROOT / "monthly-game-catalog.json").read_text())["games"]
    if args.snapshot:
        flat = json.loads(args.snapshot.read_text(encoding="utf-8"))
        report = audit(room_from_rules(prior), flat, catalog, prior, tags_available=False)
        report["source"] = "approved refresh snapshot and last synchronized game settings"
    else:
        report = audit(read_url(URL), read_url(SCORES_URL), catalog, prior)
        report["source"] = "live room and approved score endpoints"
    print(json.dumps(report, ensure_ascii=True, indent=2))
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as out:
            out.write(report_markdown(report))


if __name__ == "__main__":
    main()
