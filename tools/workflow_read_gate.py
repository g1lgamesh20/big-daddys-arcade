#!/usr/bin/env python3
"""Guard production reads before the real job starts; no iScored/OneDrive calls here.

GitHub reports a gated/skipped job's workflow as successful. Inspect the real
job, not the workflow conclusion, so no-op dispatches cannot erase a failure,
fake freshness or reset the recovery clock. Actual failures stay visible.
"""
import argparse
import datetime as dt
import json
import os
import subprocess
import time
from pathlib import Path
from zoneinfo import ZoneInfo

UTC = dt.timezone.utc
NY = ZoneInfo("America/New_York")
# workflow: (real job name, min age after success, cooldown after failure)
POLICIES = {
    "update-legends.yml": ("update", 20, 90),
    "auto-challenge-awards.yml": ("awards", 105, 150),
    "sync-iscored-game-scoring.yml": ("sync", 180, 240),
    "guy-night-rankings.yml": ("refresh", 0, 180),
}
RECOVERY_AGES = {"update-legends.yml": 35, "auto-challenge-awards.yml": 150}
WINDOW = dt.timedelta(hours=12)


def stamp(value):
    if not isinstance(value, str):
        raise ValueError("Missing run timestamp")
    parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Naive run timestamp")
    return parsed.astimezone(UTC)


def gh_json(path):
    for attempt in range(3):
        try:
            result = subprocess.run(["gh", "api", path, "--method", "GET"],
                                    capture_output=True, text=True, check=True, timeout=12)
            return json.loads(result.stdout)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, json.JSONDecodeError):
            if attempt == 2:
                raise RuntimeError("GitHub run history unavailable; refusing source read") from None
            time.sleep(2 * (attempt + 1))


def read_history(repo, workflow, now, current_run=0, *, api=gh_json, recovery=False):
    """Read enough completed real jobs to determine the latest consecutive failures.

    A skipped primary is deliberately not counted as either success or failure.
    Never consume arbitrary PR runs or treat unavailable API as an empty list.
    """
    actual, _, _ = POLICIES[workflow]
    since = (now - (dt.timedelta(hours=26) if workflow == "guy-night-rankings.yml" else WINDOW)).strftime("%Y-%m-%dT%H:%M:%SZ")
    root = f"repos/{repo}/actions"
    # Query at most the last 12 hours, bounded, with an explicit completeness check.
    # Python receives decoded JSON only; no shell interpolation.
    payload = api(f"{root}/workflows/{workflow}/runs?branch=main&per_page=100&created=%3E%3D{since}")
    runs = payload["workflow_runs"]
    if not isinstance(runs, list) or int(payload["total_count"]) > len(runs):
        raise RuntimeError("Incomplete workflow run history; refusing extra source read")
    # Check the entire list before walking completed jobs; recovery cannot
    # dispatch if a primary is queued or in progress.
    if recovery and any(int(r["id"]) != current_run and r["event"] != "pull_request"
                        and r["status"] != "completed" for r in runs):
        return [], True
    rows = []
    for run in runs:
        rid = int(run["id"])
        if rid == current_run or run["event"] == "pull_request":
            continue
        if run["head_branch"] != "main":
            raise RuntimeError("Unexpected workflow branch")
        if run["status"] != "completed":
            if recovery:
                return [], True
            # Primary workflows own their concurrency lock; ignore queued successors.
            continue
        if run["conclusion"] in ("skipped", "cancelled"):
            # A cancelled run may have reached the real read before cancellation.
            # Inspect its real job rather than assuming it did no work.
            if run["conclusion"] == "skipped":
                continue
        jobs = api(f"{root}/runs/{rid}/jobs?filter=latest&per_page=100")
        if int(jobs["total_count"]) > len(jobs["jobs"]):
            raise RuntimeError("Incomplete workflow job history")
        matching = [job for job in jobs["jobs"] if job["name"] == actual]
        if len(matching) > 1:
            raise RuntimeError("Ambiguous primary job")
        if not matching:
            # Gate itself errored or the run was cancelled before jobs were created.
            # No source read could have occurred.
            continue
        job = matching[0]
        result = job["conclusion"]
        if result in ("skipped", None):
            continue
        if result not in ("success", "failure", "cancelled", "timed_out", "action_required", "startup_failure", "neutral", "stale"):
            raise RuntimeError("Unknown real job outcome")
        completed = stamp(job.get("completed_at") or run["updated_at"])
        if completed > now + dt.timedelta(minutes=5):
            raise RuntimeError("Unexpected future job timestamp")
        rows.append((completed, result))
        # Each primary uses a non-overlapping workflow concurrency group.
        # A genuine success ends the streak; the maximum backoff is doubled.
        # The workbook additionally needs its two-attempt daily cap.
        if result == "success" or len(rows) >= 2:
            break
    rows.sort(reverse=True)
    return rows, False


def eligible(rows, now, workflow, *, recovery=False, force=False):
    """All entry paths share per-workflow cooldown; force only bypasses freshness."""
    _, minimum, cooldown = POLICIES[workflow]
    failures = 0
    for _, result in rows:
        if result == "success":
            break
        failures += 1
    if workflow == "guy-night-rankings.yml" and not force:
        today = now.astimezone(NY).date()
        attempts_today = sum(when.astimezone(NY).date() == today for when, _ in rows)
        if attempts_today >= 2:
            return False, "daily_workbook_attempt_limit"
    if failures:
        delay = cooldown * (2 if failures >= 2 else 1)
        if now - rows[0][0] < dt.timedelta(minutes=delay):
            return False, f"cooldown_{delay}m_after_unsuccessful_primary"
    latest = next((when for when, result in rows if result == "success"), None)
    minimum = RECOVERY_AGES.get(workflow, minimum) if recovery else minimum
    if latest is not None and not force and now - latest < dt.timedelta(minutes=minimum):
        return False, "recent_actual_success"
    return True, "source_read_due"


def workbook_due(snapshot, now, *, recovery=False, force=False):
    """One verified daily read, based on the Eastern date, including DST."""
    local = now.astimezone(NY)
    if not isinstance(snapshot, dict):
        raise ValueError("Invalid workbook snapshot")
    day = snapshot.get("updated")
    if not isinstance(day, str):
        raise ValueError("Missing workbook snapshot date")
    old = dt.date.fromisoformat(day)
    if old > local.date():
        raise ValueError("Workbook snapshot date unexpectedly in future")
    if old == local.date() and not force:
        return False, "workbook_already_verified_today"
    boundary = dt.time(5, 30) if recovery else dt.time(5, 0)
    if local.time() < boundary and not force:
        return False, "before_daily_import_window"
    return True, "workbook_due"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--workflow", choices=POLICIES, required=True)
    p.add_argument("--mode", choices=("primary", "recovery"), required=True)
    p.add_argument("--github-output", required=True)
    p.add_argument("--workbook", default="guy-night-rankings.json")
    p.add_argument("--force", action="store_true", help="Authorized operator: bypass freshness only; never cooldown")
    args = p.parse_args()
    now = dt.datetime.now(UTC)
    recovery = args.mode == "recovery"
    proceed, reason = True, "source_read_due"
    if args.workflow == "guy-night-rankings.yml":
        proceed, reason = workbook_due(json.loads(Path(args.workbook).read_text()), now,
                                       recovery=recovery, force=args.force)
    if proceed:
        rows, pending = read_history(os.environ["GITHUB_REPOSITORY"], args.workflow, now,
                                     int(os.environ.get("GITHUB_RUN_ID", "0")), recovery=recovery)
        if pending:
            proceed, reason = False, "primary_already_pending"
        else:
            proceed, reason = eligible(rows, now, args.workflow, recovery=recovery, force=args.force)
    print(f"{args.workflow}: {reason}; proceed={str(proceed).lower()}")
    with open(args.github_output, "a", encoding="utf-8") as out:
        out.write(f"proceed={str(proceed).lower()}\nreason={reason}\n")
    if not proceed:
        summary = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary:
            with open(summary, "a", encoding="utf-8") as out:
                out.write(f"**Deferred — no source read attempted:** {args.workflow}: {reason}.\n")


if __name__ == "__main__":
    main()
