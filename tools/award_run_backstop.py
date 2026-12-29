#!/usr/bin/env python3
"""Decide whether a missed automatic achievement run needs recovering.

Input is the JSON array from 'gh run list --workflow auto-challenge-awards.yml'.
This checks completed successful executions, never score timestamps or
unapproved candidate records. The actual awards stay in the existing, locked,
idempotent issuance workflow.
"""
import argparse
import json
from datetime import datetime, timedelta, timezone

MAX_SUCCESS_AGE_MINUTES = 150
FAILURE_COOLDOWN_MINUTES = 150

def parse_time(value):
    if not isinstance(value, str):
        return None
    try:
        timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return timestamp.astimezone(timezone.utc) if timestamp.tzinfo else None
    except ValueError:
        return None

def need_recovery(runs, now, max_age_minutes=MAX_SUCCESS_AGE_MINUTES):
    if now.tzinfo is None or max_age_minutes <= 0:
        raise ValueError("Need aware time and positive threshold")
    if not isinstance(runs, list):
        raise ValueError("Expected GitHub workflow run list")
    completed = []
    for run in runs:
        if not isinstance(run, dict):
            return False, "invalid_run_history"
        if run.get("status") != "completed":
            return False, "award_run_already_pending"
        stamp = parse_time(run.get("updatedAt") or run.get("createdAt"))
        conclusion = run.get("conclusion")
        if stamp is None or not conclusion or stamp > now.astimezone(timezone.utc) + timedelta(minutes=5):
            return False, "invalid_run_history"
        completed.append((stamp, conclusion))
    completed.sort(reverse=True)
    # The primary runs every two hours. Recovery is for a missed run, not
    # repeated retries of a recent failure or iScored permission denial.
    if completed and completed[0][1] != "success":
        failures = 0
        for _, conclusion in completed:
            if conclusion == "success":
                break
            failures += 1
        cooldown = FAILURE_COOLDOWN_MINUTES * (2 if failures >= 2 else 1)
        if (now.astimezone(timezone.utc) - completed[0][0]).total_seconds()/60 < cooldown:
            return False, "recent_award_failure_cooldown"
    succeeded = [stamp for stamp, conclusion in completed if conclusion == "success"]
    if not succeeded:
        return True, "no_recent_success"
    age = (now.astimezone(timezone.utc) - max(succeeded)).total_seconds() / 60
    if age < -5:
        return False, "future_success_timestamp"
    return (age > max_age_minutes), ("stale" if age > max_age_minutes else "recent_success")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--runs-json", required=True)
    parser.add_argument("--github-output", required=True)
    args=parser.parse_args()
    with open(args.runs_json, encoding="utf-8") as src:
        runs=json.load(src)
    needed, reason=need_recovery(runs, datetime.now(timezone.utc))
    print(f"Automatic award recovery: {reason}; dispatch={str(needed).lower()}")
    with open(args.github_output,"a",encoding="utf-8") as out:
        out.write(f"dispatch={str(needed).lower()}\nreason={reason}\n")

if __name__ == "__main__":
    main()
