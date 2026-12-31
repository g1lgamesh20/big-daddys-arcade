#!/usr/bin/env python3
"""Recover missed same-day announcements using acceptance ledgers, never score reads."""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
from zoneinfo import ZoneInfo

from send_holiday_event_push import events_for, birthday_events_for, event_idempotency_key, within_announcement_window
from thursday_calendar import olympics_thursday
from workflow_read_gate import gh_json, stamp

NY = ZoneInfo("America/New_York")
UTC = dt.timezone.utc
ROOT = Path(__file__).resolve().parents[1]
GRACE = dt.time(9, 15)
COOLDOWN = dt.timedelta(minutes=45)


def read(root, filename):
    return json.loads((root / filename).read_text(encoding="utf-8"))


def due(root, now):
    """Return only the original workflow inputs needed today. Never send anything."""
    local = now.astimezone(NY)
    day = local.date()
    if local.time() < GRACE:
        return {}
    jobs = {}
    if within_announcement_window(local):
        events = events_for(day) + birthday_events_for(day, read(root, "player-birthdays.json"))
        if events:
            ledger = read(root, "holiday-notification-state.json")
            if ledger.get("schema_version") != 1 or not isinstance(ledger.get("accepted"), dict):
                raise ValueError("Invalid holiday acceptance ledger")
            accepted = ledger["accepted"]
            for idem, record in accepted.items():
                if not isinstance(record, dict) or not isinstance(record.get("kind"), str):
                    raise ValueError("Invalid holiday acceptance record")
                if event_idempotency_key(dt.date.fromisoformat(record["date"]), record["kind"]) != idem:
                    raise ValueError("Invalid holiday acceptance key")
                stamp(record["accepted_at"])
            if any(event_idempotency_key(day, event[0]) not in accepted for event in events):
                jobs["holiday-event-push.yml"] = "holiday"
    if day.weekday() == 3:
        ledger = read(root, "thursday-notification-state.json")
        weeks = ledger.get("announced_weeks")
        if not isinstance(weeks, list) or any(not isinstance(w, str) for w in weeks):
            raise ValueError("Invalid Thursday acceptance ledger")
        if day.isoformat() not in weeks:
            feed = read(root, "thursday-challenge.json")
            current = feed.get("week") == day.isoformat()
            olympics = olympics_thursday(day)
            ready = current and (
                (feed.get("status") == "frozen" and
                 (feed.get("event") == "arcade_olympics" and olympics or
                  feed.get("event") == "fight_club" and not olympics)) or
                (not olympics and feed.get("status") == "live" and
                 isinstance(feed.get("game"), str) and bool(feed["game"].strip()))
            )
            # If selection has not yet been published, the normal workflow
            # must build it. Do not fabricate a game or send a stale week.
            jobs["thursday-challenge.yml"] = "notification" if ready else "build"
    return jobs


def recovery_allowed(repo, workflow, now, *, api=gh_json):
    """Use complete run history; never enqueue over an active or recent attempt."""
    local = now.astimezone(NY)
    boundary = dt.datetime.combine(local.date(), dt.time(9), NY).astimezone(UTC)
    since = (now.astimezone(UTC) - dt.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload = api(f"repos/{repo}/actions/workflows/{workflow}/runs?branch=main&per_page=100&created=%3E%3D{since}")
    runs = payload["workflow_runs"]
    if not isinstance(runs, list) or int(payload["total_count"]) > len(runs):
        raise RuntimeError("Incomplete announcement run history")
    for run in runs:
        if run["event"] == "pull_request":
            continue
        if run["head_branch"] != "main":
            raise RuntimeError("Unexpected announcement workflow branch")
        if run["status"] != "completed":
            return False, "primary_pending"
        end = stamp(run["updated_at"])
        if end > now + dt.timedelta(minutes=5):
            raise RuntimeError("Future announcement run timestamp")
        if end >= boundary and now - end < COOLDOWN:
            return False, "recent_attempt"
    return True, "missing_acceptance"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--github-output", required=True)
    args = p.parse_args()
    now = dt.datetime.now(UTC)
    outputs = {"holiday": "false", "thursday": "none"}
    for workflow, mode in due(ROOT, now).items():
        allowed, reason = recovery_allowed(os.environ["GITHUB_REPOSITORY"], workflow, now)
        print(f"{workflow}: {reason}; recovery={mode if allowed else 'deferred'}")
        if allowed:
            if mode == "holiday":
                outputs["holiday"] = "true"
            else:
                outputs["thursday"] = mode
    with open(args.github_output, "a", encoding="utf-8") as out:
        for key, value in outputs.items():
            out.write(f"{key}={value}\n")
    print("Announcement recovery gate:", outputs)


if __name__ == "__main__":
    main()
