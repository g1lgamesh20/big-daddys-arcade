"""Shared iScored comparison rules for approved numeric scores.

Smallest ranking key wins. Never interpret a win/loss result as points.
The catalog is the published read-only iScored metadata, keyed by game ID.
Unlisted IDs keep the legacy comparator for offline fixtures; production
scoreboard refresh explicitly requires known metadata before publishing.
"""
import json
from functools import lru_cache
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[1] / 'iscored-game-scoring.json'
STATUS = CATALOG.with_name('iscored-inventory-status.json')
STANDARD = {'score_type': 'points', 'sort_ascending': False}

@lru_cache(maxsize=1)
def catalog():
    data = json.loads(CATALOG.read_text(encoding='utf-8'))
    if data.get('schema_version') != 1 or not isinstance(data.get('games'), dict) or not data['games']:
        raise ValueError('Invalid iScored scoring catalog')
    retained = {}
    if STATUS.exists():
        status = json.loads(STATUS.read_text(encoding='utf-8'))
        retained = status.get('retained_scoring_rules', {})
        if not isinstance(retained, dict):
            raise ValueError('Invalid retained scoring metadata')
    games = {**retained, **data['games']}
    for rule in games.values():
        if rule.get('score_type') not in ('points', 'time', 'winslosses') or type(rule.get('sort_ascending')) is not bool:
            raise ValueError('Invalid iScored scoring rule')
    return games

def rule(game_id):
    return catalog().get(str(game_id), STANDARD)

def numeric(game_id):
    return rule(game_id)['score_type'] != 'winslosses'

def ascending(game_id):
    return rule(game_id)['sort_ascending']

def rank_key(game_id, score):
    if not numeric(game_id):
        raise ValueError('Win/loss requires explicit match evidence')
    return score if ascending(game_id) else -score

def better(game_id, candidate, previous):
    return rank_key(game_id, candidate) < rank_key(game_id, previous)

def best_score(game_id, scores):
    return min(scores, key=lambda s: rank_key(game_id, s))

def signature(game_id):
    r = rule(game_id)
    return r['score_type'] + (':ascending' if r['sort_ascending'] else ':descending')

def valid_baseline(game_id, record):
    # Legacy normal-point baselines retain their historical meaning. A
    # direction-sensitive baseline without a rule marker is NOT trustworthy.
    return numeric(game_id) and record.get('scoring_rule', 'points:descending') == signature(game_id)

def display(game_id, score):
    if rule(game_id)['score_type'] == 'time':
        seconds, ms = divmod(score, 1000)
        minutes, seconds = divmod(seconds, 60)
        # Dragster measures hundredths. The final stored digit is Don's
        # ranking suffix, not a measured millisecond. Preserve it for ordering.
        if str(game_id) == '50333':
            return f'{minutes}:{seconds:02d}.{ms // 10:02d}'
        return f'{minutes}:{seconds:02d}.{ms:03d}'
    return f'{score:,}'

def score_phrase(game_id, score):
    value = display(game_id, score)
    return value if rule(game_id)['score_type'] == 'time' else value + ' points'

def public_fields(game_id, score):
    if signature(game_id) == 'points:descending':
        return {}
    return {'scoring_rule': signature(game_id), 'display_score': display(game_id, score)}

def require_known(rows):
    unknown = {str(r['game']) for r in rows if isinstance(r, dict) and r.get('game') is not None} - catalog().keys()
    if unknown:
        raise ValueError('Unrecognized game IDs; sync iScored scoring metadata first: ' + ', '.join(sorted(unknown)))
