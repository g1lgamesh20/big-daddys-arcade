#!/usr/bin/env python3
"""Read-only refresh-backstop gate for GitHub Actions.

This does not refresh scores, change achievement files, or send notifications.
When the last successful refresh is older than 35 minutes, a separate GitHub
workflow may dispatch the EXISTING update-legends.yml workflow. The primary
workflow still owns medal notification deduplication and commit safety.
A recent unsuccessful primary run puts extra recovery dispatches on cooldown;
regular scheduled/manual primary runs and failure reporting are unchanged.
"""
import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from refresh_health import parse_utc

DEFAULT_MAX_AGE_MINUTES = 35
RECOVERY_COOLDOWN_MINUTES = 90

def should_dispatch(heartbeat, now, max_age_minutes=DEFAULT_MAX_AGE_MINUTES):
    if now.tzinfo is None:
        raise ValueError('Current time must be timezone-aware')
    if max_age_minutes <= 0:
        raise ValueError('Threshold must be positive')
    if not isinstance(heartbeat,dict) or heartbeat.get('schema_version') != 1:
        return True, 'missing_or_invalid_heartbeat'
    past=parse_utc(heartbeat.get('last_success_at'))
    if past is None:
        return True, 'missing_or_invalid_timestamp'
    delta=(now.astimezone(timezone.utc)-past).total_seconds()/60
    if delta < -5:
        return True, 'untrusted_future_heartbeat'
    if delta <= max_age_minutes:
        return False, 'fresh'
    return True, 'stale'

def recovery_attempt_gate(runs, now, cooldown_minutes=RECOVERY_COOLDOWN_MINUTES):
    """Fail closed on unavailable run history; never pile onto a recent failure."""
    if now.tzinfo is None or cooldown_minutes <= 0:
        raise ValueError('A timezone-aware time and positive cooldown are required')
    if not isinstance(runs, list):
        return False, 'run_history_unavailable'
    now = now.astimezone(timezone.utc)
    completed_runs = []
    for run in runs:
        if not isinstance(run, dict) or not isinstance(run.get('status'), str):
            return False, 'invalid_run_history'
        if run['status'] != 'completed':
            return False, 'primary_run_pending'
        conclusion = run.get('conclusion')
        if not isinstance(conclusion, str) or not conclusion:
            return False, 'invalid_run_history'
        completed = parse_utc(run.get('updatedAt'))
        if completed is None or completed > now + timedelta(minutes=5):
            return False, 'invalid_run_timestamp'
        completed_runs.append((completed, conclusion))
    # A successful run ends the outage. Do not replay failed runs from a
    # prior outage, or let extra recovery compete with the regular schedule.
    consecutive_failures = 0
    completed_runs.sort(reverse=True)
    for completed, conclusion in completed_runs:
        if conclusion == 'success':
            break
        consecutive_failures += 1
    if consecutive_failures:
        delay = cooldown_minutes * (2 if consecutive_failures >= 2 else 1)
        if now - completed_runs[0][0] < timedelta(minutes=delay):
            return False, 'recent_primary_failure_cooldown'
    return True, 'recovery_allowed'


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--heartbeat',default='refresh-health.json')
    parser.add_argument('--github-output',default='')
    parser.add_argument('--recent-runs',help='JSON from gh run list for primary main-branch runs')
    args=parser.parse_args()
    path=Path(args.heartbeat)
    try:
        data=json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
    except (ValueError, OSError):
        data=None
    now=datetime.now(timezone.utc)
    dispatch,reason=should_dispatch(data,now)
    if dispatch and args.recent_runs:
        try:
            runs=json.loads(Path(args.recent_runs).read_text(encoding='utf-8'))
        except (ValueError, OSError):
            runs=None
        allowed,attempt_reason=recovery_attempt_gate(runs,now)
        if not allowed:
            dispatch,reason=False,attempt_reason
    print('Score refresh backstop:',reason, '- dispatch needed:',str(dispatch).lower())
    if args.github_output:
        with open(args.github_output,'a',encoding='utf-8') as output:
            output.write('dispatch='+str(dispatch).lower()+'\n')
            output.write('reason='+reason+'\n')
    return dispatch

if __name__ == '__main__':
    main()
