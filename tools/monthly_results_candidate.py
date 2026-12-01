#!/usr/bin/env python3
"""Build an auditable monthly candidate podium, never claim approval-queue completeness.

The public iScored API exposes approved scores, not the outstanding approval
queue. This tool deliberately does not write monthly-final-results.json,
issue trophies, or send notifications.
"""
import json
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from monthly_benchmark import bounds, get_scores
import re
from iscored_timestamp import parse_iscored_time

ROOT = Path(__file__).resolve().parents[1]
NY = ZoneInfo('America/New_York')

def candidate(month, game_id, rows, now=None):
    now = (now or datetime.now(timezone.utc)).astimezone(NY)
    start, end = bounds(month)
    if now < end.replace(hour=12):
        raise ValueError('Monthly candidate cannot be computed before noon Eastern on the first')
    best = {}
    invalid_dates = 0
    for row in rows:
        if not isinstance(row, dict) or str(row.get('game')) != str(game_id):
            continue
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
        if not re.fullmatch(r'[A-Z0-9 ]{1,3}', name) or score < 0 or isinstance(row.get('score'), bool):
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
    return {
        'month': month, 'game_id': str(game_id), 'status': 'candidate_not_verified',
        'source': 'iscored_visible_approved_scores',
        'approval_queue_complete': 'unknown',
        'original_submission_timestamps_verified': False,
        'unparseable_selected_game_dates': invalid_dates,
        'podium': podium,
        'generated_at': now.isoformat(),
    }

def main():
    now = datetime.now(timezone.utc).astimezone(NY)
    previous = (now.replace(day=1).date()).toordinal() - 1
    month = datetime.fromordinal(previous).strftime('%Y-%m')
    archive = json.loads((ROOT / 'published-monthly-challenge-history.json').read_text())
    item = archive['months'][month]
    output = candidate(month, item['game_id'], get_scores(), now)
    path = ROOT / 'monthly-results-candidate.json'
    path.write_text(json.dumps(output, indent=2) + '\n')
    print('Wrote candidate only; no verified winners, awards, or notifications')

if __name__ == '__main__':
    main()
