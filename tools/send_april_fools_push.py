#!/usr/bin/env python3
"""April Fools 9 AM Eastern announcements. No awards are issued."""
import argparse
import datetime as dt
import hashlib
import json
import os
import sys
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from zoneinfo import ZoneInfo

EASTERN = ZoneInfo("America/New_York")
APP_ID = "6aca5b1a-5845-489a-a739-4d979d7f7cb4"
ARCADE_URL = "https://g1lgamesh20.github.io/big-daddys-arcade/"
# Explicitly approved available circus/clown game IDs; checked against the existing catalog.
CLOWN_GAME_IDS = ("70346", "51765", "50230", "50231", "50232", "114354", "114356")

def select_game(year, catalog_path="monthly-game-catalog.json", pool_path="monthly-game-pool.json"):
    catalog = json.loads(Path(catalog_path).read_text())["games"]
    excluded = set(map(str, json.loads(Path(pool_path).read_text())["excluded_game_ids"]))
    available = sorted((game_id, catalog[game_id]) for game_id in CLOWN_GAME_IDS
                       if game_id in catalog and game_id not in excluded)
    if not available:
        raise ValueError("No eligible clown games; refusing to announce an unavailable game")
    # Stable annual selection; independent of time zone, process and Python hash randomization.
    index = int.from_bytes(hashlib.sha256(f"arcade-april-fools:{year}".encode()).digest()[:8], "big") % len(available)
    return available[index]

def event_for(day):
    if day.year < 2027:
        return None
    if (day.month, day.day) == (4, 1):
        game_id, game_name = select_game(day.year)
        return ("invitation", "🤡 APRIL FOOLS ARCADE CHALLENGE!",
                f"Today's special Holiday Legends challenge: {game_name}! Submit an approved score today to chase the APRIL FOOLS achievement. ONE CREDIT ONLY!",
                game_id)
    if (day.month, day.day) == (4, 2):
        return ("reveal", "🤡 APRIL FOOLS!",
                "You didn't really think we were giving out a trophy THAT easily, did you? Thanks for playing along!",
                None)
    return None

def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", help="Eastern YYYY-MM-DD (preview only)")
    parser.add_argument("--send", action="store_true")
    args = parser.parse_args()
    now = dt.datetime.now(EASTERN)
    if args.date and args.send:
        raise ValueError("Date overrides are preview-only")
    if args.send and now.hour != 9:
        print("Outside 9 AM Eastern; skipping")
        return
    day = dt.date.fromisoformat(args.date) if args.date else now.date()
    event = event_for(day)
    if event is None:
        print("No April Fools event on", day)
        return
    kind, title, body, game_id = event
    print(json.dumps({"date": str(day), "kind": kind, "title": title, "message": body,
                      "game_id": game_id, "send": args.send}, ensure_ascii=False))
    if not args.send:
        return
    key = os.environ.get("ONESIGNAL_REST_API_KEY", "").strip()
    if not key:
        raise ValueError("Missing ONESIGNAL_REST_API_KEY")
    idem = str(uuid.uuid5(uuid.NAMESPACE_URL, f"big-daddys-arcade:april-fools:{day}:{kind}"))
    payload = {"app_id": APP_ID, "included_segments": ["All"],
               "headings": {"en": title}, "contents": {"en": body},
               "url": ARCADE_URL, "idempotency_key": idem,
               "data": {"kind": "april_fools", "event": kind, "date": str(day),
                        "game_id": game_id}}
    req = Request("https://api.onesignal.com/notifications",
                  data=json.dumps(payload).encode(),
                  headers={"Authorization": "Key " + key, "Content-Type": "application/json",
                           "Accept": "application/json"}, method="POST")
    try:
        with urlopen(req, timeout=30) as response:
            result = json.load(response)
        if not result.get("id"):
            raise RuntimeError("OneSignal did not confirm notification ID")
        print("OneSignal accepted push:", result["id"])
    except HTTPError as exc:
        raise RuntimeError("OneSignal HTTP " + str(exc.code)) from None
    except URLError as exc:
        raise RuntimeError("OneSignal connection failed") from exc

if __name__ == "__main__":
    try:
        run()
    except (ValueError, RuntimeError) as exc:
        print("April Fools push failed:", exc, file=sys.stderr)
        sys.exit(1)
