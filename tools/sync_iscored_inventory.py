#!/usr/bin/env python3
"""Synchronize public iScored game metadata only, without touching scores or eligibility.

The full room feed is authoritative for current IDs/names/scoring/artwork paths.
Historical inventory and logo map are additive: absent games and blank artwork
never destroy a prior record. The status file distinguishes active and absent IDs.
No raw feed or player data is saved. All validation precedes file writes.
"""
import argparse
import json
import os
import re
import tempfile
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from sync_iscored_game_scoring import URL, normalize

ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"[0-9]{1,12}\Z")
LOGO = re.compile(r"/(?:community/)?images/games/game[0-9]{1,12}\Z")
ROOM = "1118"
SCORING = "iscored-game-scoring.json"
INVENTORY = "marquee-game-inventory.json"
LOGOS = "game-logo-map.json"
STATUS = "iscored-inventory-status.json"
TAGS = "iscored-game-tags.json"
# More specific game types take precedence over the broad Arcade tag.
# A console port with an explicit Arcade tag remains Arcade.
CATEGORY_RULES = (
    ("Pinball", {"pinball", "fx3"}),
    ("Driving", {"driving"}),
    ("Gun", {"gun"}),
    ("Arcade", {"arcade"}),
    ("Console", {"atari 2600", "nes", "snes", "gameboy", "game boy",
                 "sega genesis", "sega dreamcast", "turbografx 16", "ps1", "ps2", "ps3",
                 "playstation", "playstation 2", "playstation 3", "n64", "nintendo 64"}),
    ("Other", {"other"}),
)

def normalize_tags(value):
    """None/empty is an explicit untagged game; invalid data is not."""
    if value is None or value == "":
        return []
    if isinstance(value, str):
        value = json.loads(value)
    if not isinstance(value, list) or len(value) > 64:
        raise ValueError("Unexpected game tags")
    if not all(isinstance(tag, str) and tag.strip() and len(tag) <= 100 and
               not any(ord(c) < 32 or ord(c) == 127 for c in tag) for tag in value):
        raise ValueError("Invalid game tag")
    return sorted(set(tag.strip() for tag in value), key=lambda tag: (tag.casefold(), tag))

def category_for(tags):
    keys = {tag.casefold() for tag in tags}
    return next((category for category, matches in CATEGORY_RULES if keys & matches), None)

def plan_tags(raw, previous):
    if previous is None:
        previous = {"schema_version": 1, "games": {}}
    if previous.get("schema_version") != 1 or not isinstance(previous.get("games"), dict):
        raise ValueError("Invalid prior tag metadata")
    games = {}
    for gid, entry in previous["games"].items():
        if not ID.fullmatch(gid) or not isinstance(entry, dict) or not isinstance(entry.get("tags"), list):
            raise ValueError("Invalid saved tag entry")
        tags = normalize_tags(entry["tags"])
        games[gid] = {"tags": tags, "category": category_for(tags)}
    unavailable = []
    active = []
    for row in raw:
        gid = str(row["gameID"])
        active.append(gid)
        try:
            if "tags" not in row:
                raise ValueError("Tags missing from room response")
            tags = normalize_tags(row["tags"])
        except (ValueError, TypeError):
            unavailable.append(gid)
            continue
        games[gid] = {"tags": tags, "category": category_for(tags)}
    return {"schema_version": 1, "games": games, "active_ids": sorted(active, key=int),
            "unavailable_tag_ids": sorted(unavailable, key=int)}


def read_json(root, name):
    with (root / name).open(encoding="utf-8") as f:
        return json.load(f)

def validated_maps(previous, inventory, logos):
    if previous.get("schema_version") != 1 or not isinstance(previous.get("games"), dict):
        raise ValueError("Invalid prior scoring metadata")
    if not isinstance(inventory.get("games"), dict) or not isinstance(logos, dict):
        raise ValueError("Invalid prior inventory/logo map")
    if not all(ID.fullmatch(k) and isinstance(v, str) and v.strip() for k,v in inventory["games"].items()):
        raise ValueError("Invalid prior inventory record")
    if not all(ID.fullmatch(k) and isinstance(v, str) and LOGO.fullmatch(v) for k,v in logos.items()):
        raise ValueError("Invalid prior logo map")
    if not all(ID.fullmatch(k) and isinstance(v, dict) and isinstance(v.get("name"), str) and v["name"].strip()
               for k,v in previous["games"].items()):
        raise ValueError("Invalid prior scoring record")

def track_absence(absent, previous, prior_status, now):
    """Confirm retirement only after 24 hours and a later valid snapshot."""
    prior_status = prior_status if prior_status is not None else {}
    prior = prior_status.get("absence_observations", {})
    saved = prior_status.get("retained_scoring_rules", {})
    if not isinstance(prior, dict) or not isinstance(saved, dict):
        raise ValueError("Invalid saved retirement state")
    if now.tzinfo is None:
        raise ValueError("Retirement clock must be timezone aware")
    now = now.astimezone(timezone.utc)
    observations, retained = {}, {}
    for gid in absent:
        item = prior.get(gid)
        if item is None:
            item = {"first_missing_at": now.isoformat()}
        elif not isinstance(item, dict):
            raise ValueError("Invalid absence observation")
        else:
            item = dict(item)
            first = datetime.fromisoformat(item["first_missing_at"])
            if first.tzinfo is None or first > now:
                raise ValueError("Invalid absence timestamp")
            if "retired_at" in item:
                retired = datetime.fromisoformat(item["retired_at"])
                if retired.tzinfo is None or retired > now or retired - first < timedelta(hours=24):
                    raise ValueError("Invalid retirement timestamp")
            elif now - first >= timedelta(hours=24):
                item["retired_at"] = now.isoformat()
        observations[gid] = item
        rule = previous["games"].get(gid, saved.get(gid))
        if rule is not None:
            if not isinstance(rule, dict) or rule.get("score_type") not in ("points", "time", "winslosses") or type(rule.get("sort_ascending")) is not bool:
                raise ValueError("Invalid retained scoring rule")
            retained[gid] = dict(rule)
    retired = sorted((gid for gid, item in observations.items() if "retired_at" in item), key=int)
    return {"absence_observations": observations, "retired_ids": retired,
            "pending_retirement_ids": sorted(absent - set(retired), key=int),
            "retained_scoring_rules": retained}

def plan(raw, previous, inventory, logos, *, minimum=300, prior_tags=None, prior_status=None, now=None):
    validated_maps(previous, inventory, logos)
    current = normalize(raw)
    games = current["games"]
    if len(games) < minimum or len(games) < len(previous["games"]) * .95:
        raise ValueError("Room inventory unexpectedly small; no update")
    for row in raw:
        if not ID.fullmatch(str(row["gameID"])) or str(row.get("RoomID")) != ROOM:
            raise ValueError("Invalid game ID or wrong/missing room")
        if "GameLogo" not in row:
            raise ValueError("Incomplete room metadata: GameLogo missing")
    names = {**{k:v["name"] for k,v in previous["games"].items()}, **inventory["games"]}
    current_names = {k:v["name"] for k,v in games.items()}
    merged_names = {**names, **current_names}
    merged_logos = dict(logos)
    missing_source, invalid_source = [], []
    for row in raw:
        gid = str(row["gameID"])
        logo = row["GameLogo"]
        if logo is None or logo == "":
            missing_source.append(gid)
        elif not isinstance(logo, str) or not LOGO.fullmatch(logo):
            invalid_source.append(gid)
        else:
            merged_logos[gid] = logo
    active = set(games)
    ordered = lambda xs: sorted(xs, key=int)
    missing_display = active - set(merged_logos)
    status = {
        "schema_version": 1,
        "active_game_count": len(active),
        "known_game_count": len(merged_names),
        "active_ids": ordered(active),
        "absent_from_current_feed_ids": ordered(set(merged_names) - active),
        "active_mapped_count": len(active & set(merged_logos)),
        "missing_source_logo_ids": ordered(missing_source),
        "invalid_source_logo_ids": ordered(invalid_source),
        "missing_display_logo_ids": ordered(missing_display),
        "retained_logo_ids": ordered((set(missing_source) | set(invalid_source)) & set(logos)),
    }
    status.update(track_absence(set(merged_names) - active, previous, prior_status, now or datetime.now(timezone.utc)))
    report = {
        "new_game_ids": ordered(active - set(names)),
        "new_inventory_ids": ordered(active - set(inventory["games"])),
        "renamed_ids": ordered(k for k in active & set(names) if current_names[k] != names[k]),
        "added_logo_ids": ordered(set(merged_logos) - set(logos)),
        "changed_logo_ids": ordered(k for k in logos if merged_logos[k] != logos[k]),
    }
    tag_data = plan_tags(raw, prior_tags)
    return {SCORING: current, INVENTORY: {"games": merged_names}, LOGOS: merged_logos,
            STATUS: status, TAGS: tag_data}, report

def serialize(data):
    return json.dumps(data, indent=2, ensure_ascii=False, sort_keys=True) + "\n"

def sync(root=ROOT, *, preview=False):
    request = Request(URL, headers={"User-Agent": "BigDaddysArcadeLegends/1.7", "Accept": "application/json"})
    with urlopen(request, timeout=45) as response:
        raw = json.load(response)
    outputs, report = plan(raw, read_json(root, SCORING), read_json(root, INVENTORY), read_json(root, LOGOS),
                           prior_tags=read_json(root, TAGS) if (root / TAGS).exists() else None,
                           prior_status=read_json(root, STATUS) if (root / STATUS).exists() else None)
    for k,v in report.items():
        print(f"{k}: {len(v)}")
    print(json.dumps({k:v for k,v in outputs[STATUS].items() if isinstance(v,int)}, sort_keys=True))
    print(f"Missing artwork: {len(outputs[STATUS]['missing_display_logo_ids'])}; absent IDs tracked, not deleted: {len(outputs[STATUS]['absent_from_current_feed_ids'])}")
    print(f"Retirement pending: {len(outputs[STATUS]['pending_retirement_ids'])}; confirmed: {len(outputs[STATUS]['retired_ids'])}")
    tags = outputs[TAGS]
    print(f"Categorized: {sum(bool(tags['games'].get(gid, {}).get('category')) for gid in tags['active_ids'])}; "
          f"tag data unavailable: {len(tags['unavailable_tag_ids'])}")
    if preview:
        return
    # Prepare every changed file first; only publish together in the workflow commit.
    staged = []
    try:
        for name,data in outputs.items():
            path = root / name
            content = serialize(data)
            if path.exists() and path.read_text(encoding="utf-8") == content:
                continue
            with tempfile.NamedTemporaryFile(dir=root, prefix=".inventory-", delete=False, mode="w", encoding="utf-8") as f:
                staged.append((Path(f.name), path))
                f.write(content)
        for temp,path in staged:
            os.replace(temp,path)
    finally:
        for temp,_ in staged:
            temp.unlink(missing_ok=True)
    print("Metadata only; no scores, player records, eligibility or awards changed.")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--preview", action="store_true", help="Validate and report without writing")
    args = p.parse_args()
    sync(preview=args.preview)
