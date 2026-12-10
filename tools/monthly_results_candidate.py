#!/usr/bin/env python3
"""Build an auditable monthly candidate podium, never claim approval-queue completeness.

The public iScored API exposes approved scores, not the outstanding approval
queue. This tool deliberately does not write monthly-final-results.json,
issue trophies, or send notifications.
"""
import json
import hashlib
from datetime import datetime, timezone
audit_datetime = datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from thursday_challenge import fetch as get_scores

def bounds(month):
    y,m=map(int,month.split('-'))
    return audit_datetime(y,m,1,tzinfo=NY), audit_datetime(y+(m==12),m%12+1,1,tzinfo=NY)
from iscored_timestamp import parse_iscored_time

ROOT = Path(__file__).resolve().parents[1]
NY = ZoneInfo('America/New_York')

def candidate(month, game_id, rows, now=None):
    now = (now or datetime.now(timezone.utc)).astimezone(NY)
    start, end = bounds(month)
    cutoff = end.replace(day=2,hour=9)
    if now < cutoff:
        raise ValueError('Monthly candidate cannot be computed before 9 AM Eastern on the second')
    best = {}
    invalid_dates = 0
    visible = []
    for row in rows:
        if not isinstance(row, dict) or str(row.get('game')) != str(game_id):
            continue
        visible.append({k:row.get(k) for k in ('id','game','name','score','date')})
        when = parse_iscored_time(row.get('date'))
        if when is None:
            invalid_dates += 1
            continue
        if not start <= when < end:
            continue
        name = str(row.get('name') or '').strip().upper()
        try:
            score = int(row.get('score'))
        except (ValueError, TypeError):
            continue
        if not name or score < 0 or isinstance(row.get('score'), bool):
            continue
        best[name] = max(best.get(name, -1), score)
    podium = []
    last_score = None
    rank = 0
    for position, (name, score) in enumerate(sorted(best.items(), key=lambda x: (-x[1], x[0])), 1):
        if score != last_score:
            rank = position
        last_score = score
        if rank > 3:
            break
        podium.append({'player': name, 'rank': rank, 'score': score})
    canonical = json.dumps(sorted(visible,key=lambda r:json.dumps(r,sort_keys=True,default=str)),sort_keys=True,separators=(',',':'),default=str)
    return {
        'snapshot_visible_rows':sorted(visible,key=lambda r:json.dumps(r,sort_keys=True,default=str)),
        'snapshot_sha256':hashlib.sha256(canonical.encode('utf-8')).hexdigest(),
        'snapshot_selected_game_row_count':len(visible),
        'snapshot_captured_at_et':now.isoformat(),
        'snapshot_cutoff_guaranteed':False,
        'snapshot_delay_seconds':int((now-cutoff).total_seconds()),
        'snapshot_exact_cutoff':now==cutoff,
        'snapshot_warning':'GitHub scheduling can run after 9 AM Eastern on the second; visible approvals at capture are not proof of approval by the 9 AM cutoff',
        'month': month, 'game_id': str(game_id), 'status': 'candidate_not_verified',
        'source': 'iscored_visible_approved_scores',
        'approval_queue_complete': 'unknown',
        'original_submission_timestamps_verified': False,
        'timestamp_policy':'postfix_developer_confirmed_original_submission_time',
        'unparseable_selected_game_dates': invalid_dates,
        'podium': podium,
        'generated_at': now.isoformat(),
    }

def main():
    now = datetime.now(timezone.utc).astimezone(NY)
    previous = (now.replace(day=1).date()).toordinal() - 1
    month = datetime.fromordinal(previous).strftime('%Y-%m')
    from monthly_challenge_control import eligible
    if not eligible(month):
        print('Monthly Challenge not eligible for this month.');return
    if now.day != 2:
        print('Not the second Eastern calendar day; no monthly snapshot capture')
        return
    if month < '2026-12':
        print('Monthly Challenge began December 2026; no earlier month to snapshot')
        return
    archive = json.loads((ROOT / 'published-monthly-challenge-history.json').read_text())
    item = archive['months'][month]
    _, end = bounds(month)
    if now < end.replace(day=2,hour=9):
        print('Before 9 AM Eastern; scheduled retry will capture later')
        return
    # Check the archive before making a network request: retries are no-ops.
    directory = ROOT / 'monthly-candidate-snapshots'
    path = directory / (month + '.json')
    if path.exists():
        previous_snapshot = json.loads(path.read_text(encoding='utf-8'))
        if previous_snapshot.get('month') != month or str(previous_snapshot.get('game_id')) != str(item['game_id']):
            raise ValueError('Existing monthly snapshot has a conflicting game identity')
        print('Immutable monthly snapshot already exists; leaving unchanged')
        return
    rows = get_scores()
    if not rows:
        raise ValueError('Empty iScored feed: refusing to seal a potentially incomplete snapshot')
    captured = datetime.now(timezone.utc).astimezone(NY)
    if captured.date()!=now.date():
        raise ValueError('Snapshot fetch crossed Eastern calendar day; refusing capture')
    output = candidate(month, item['game_id'], rows, captured)
    if not output['snapshot_selected_game_row_count']:
        raise ValueError('No selected-game rows in feed: refusing irreversible empty snapshot')
    directory = ROOT / 'monthly-candidate-snapshots'
    directory.mkdir(exist_ok=True)
    path = directory / (month + '.json')
    if path.exists():
        previous = json.loads(path.read_text(encoding='utf-8'))
        if previous.get('month') != month or str(previous.get('game_id')) != str(item['game_id']):
            raise ValueError('Existing monthly snapshot has a conflicting game identity')
        print('Immutable monthly snapshot already exists; leaving unchanged')
        return
    # Exclusive creation closes the race between the existence check and write.
    # A concurrent attempt must never truncate the first audit record.
    try:
        with path.open('x', encoding='utf-8') as stream:
            stream.write(json.dumps(output, indent=2, ensure_ascii=False) + '\n')
    except FileExistsError:
        print('Snapshot created concurrently; preserving existing audit record')
        return
    print('Captured first available approved-feed snapshot only; not verified winners')

if __name__ == '__main__':
    main()
