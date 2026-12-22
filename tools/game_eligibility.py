"""iScored tags govern new selections; legacy pool is retained for award history."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TAG_FILE = ROOT / 'iscored-game-tags.json'
VALID_ID = re.compile(r'[0-9]{1,12}\Z')
EVENTS = {'daily', 'thursday', 'monthly', 'seasonal', 'fight_club', 'duel'}

def legacy_allowed_game_ids(ids):
    pool = json.loads((ROOT / 'monthly-game-pool.json').read_text(encoding='utf-8'))
    excluded = pool.get('excluded_game_ids')
    if not isinstance(excluded, list):
        raise ValueError('Invalid legacy game pool exclusions')
    return {str(i) for i in ids} - set(map(str, excluded))

def playable_ids(data, event):
    if event not in EVENTS:
        raise ValueError('Unknown selection event')
    if not isinstance(data, dict) or data.get('schema_version') != 1 or not isinstance(data.get('games'), dict):
        raise ValueError('Invalid iScored tags')
    active, unavailable = data.get('active_ids'), data.get('unavailable_tag_ids')
    if not isinstance(active, list) or not active or not isinstance(unavailable, list) or not all(isinstance(i,str) and VALID_ID.fullmatch(i) for i in active + unavailable):
        raise ValueError('Missing or invalid active tag inventory')
    if len(set(active)) != len(active) or not set(unavailable) <= set(active):
        raise ValueError('Conflicting game tag inventory')
    blocked = set(unavailable) | {'1'}  # reserved Test Game never enters rotation
    allowed = set()
    for gid in active:
        entry = data['games'].get(gid)
        tags = entry.get('tags') if isinstance(entry, dict) else None
        if gid in blocked or not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
            continue
        names = {t.strip().casefold() for t in tags}
        if 'unplayable' in names or (event in {'thursday','monthly'} and 'challenge excluded' in names):
            continue
        allowed.add(gid)
    return allowed

def allowed_game_ids(ids, event='thursday', *, data=None):
    if data is None:
        data = json.loads(TAG_FILE.read_text(encoding='utf-8'))
        if len(data.get('active_ids', [])) < 300:
            raise ValueError('Incomplete synchronized iScored tag inventory')
    return {str(i) for i in ids} & playable_ids(data, event)
