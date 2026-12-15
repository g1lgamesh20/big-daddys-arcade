"""Shared iScored numeric comparison and display rules (game IDs, not titles)."""
import json
from functools import lru_cache
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[1] / 'iscored-game-scoring.json'
DEFAULT = {'score_type': 'points', 'sort_ascending': False}

@lru_cache(maxsize=1)
def catalog():
    data = json.loads(CATALOG.read_text(encoding='utf-8'))
    if data.get('schema_version') != 1 or not isinstance(data.get('games'), dict):
        raise ValueError('Invalid iScored scoring metadata')
    return data['games']

def rule(gid):
    result = catalog().get(str(gid), DEFAULT)
    if result.get('score_type') not in ('points','time','winslosses') or type(result.get('sort_ascending')) is not bool:
        raise ValueError('Unrecognized scoring rule')
    return result

def numeric(gid):
    return rule(gid)['score_type'] != 'winslosses'

def signature(gid):
    r = rule(gid)
    return r['score_type'] + (':ascending' if r['sort_ascending'] else ':descending')

def quality(gid, score):
    """Larger quality always wins. Raw scores remain unchanged."""
    if not numeric(gid):
        raise ValueError('Win-loss requires explicit match data')
    return -score if rule(gid)['sort_ascending'] else score

def better(gid, candidate, old):
    return quality(gid, candidate) > quality(gid, old)

def compatible(gid, saved):
    return saved.get('scoring_rule', 'points:descending') == signature(gid)

def display(gid, score):
    if rule(gid)['score_type'] == 'time':
        seconds, milliseconds = divmod(score, 1000)
        minutes, seconds = divmod(seconds, 60)
        return f'{minutes}:{seconds:02d}.{milliseconds:03d}'
    return f'{score:,}'

def annotate(row):
    gid = row.get('game_id')
    if numeric(gid):
        return {**row, 'scoring_rule': signature(gid), 'score_type': rule(gid)['score_type'],
                'display_score': display(gid, row['score'])}
    return row

def valid_transition(event):
    gid = event.get('game_id')
    return numeric(gid) and compatible(gid, event)
