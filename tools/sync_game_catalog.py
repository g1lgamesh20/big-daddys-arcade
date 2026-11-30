#!/usr/bin/env python3
"""Maintain game catalog from iScored score feed; preserve names, exclusions, operator metadata."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'monthly-game-catalog.json'
def sync_games(rows):
    existing=json.loads(CATALOG.read_text(encoding='utf-8'))
    games=existing.get('games')
    if not isinstance(games,dict):raise ValueError('Invalid game catalog')
    found={}
    for row in rows:
        if not isinstance(row,dict):continue
        gid=row.get('game')
        name=str(row.get('gameName') or '').strip()[:100]
        if gid is None or not name:continue
        found[str(gid)]=name
    if not found:raise ValueError('No games in iScored feed; refusing catalog update')
    added=0
    for gid,name in found.items():
        if gid not in games:games[gid]=name;added+=1
    # Do not remove existing IDs: no-score games may be absent from the score feed.
    # Never modify exclusions or operator aliases.
    if added:
        CATALOG.write_text(json.dumps(existing,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Catalog sync: {added} new game IDs; {len(games)} total; {len(found)} present in feed')
    return added


def merge_full_game_list(catalog, inventory, rows, expected_room=1118):
    """Merge full iScored game metadata without deleting names or operator settings.

    Pure function: callers must authenticate/fetch data separately and explicitly
    persist returned documents. Blank/invalid/foreign-room rows are ignored.
    """
    import re
    from copy import deepcopy
    from import_game_logos import merge as merge_logos
    if not isinstance(catalog, dict) or not isinstance(catalog.get('games'), dict):
        raise ValueError('Invalid monthly game catalog')
    if not isinstance(inventory, dict) or not isinstance(inventory.get('games'), dict):
        raise ValueError('Invalid marquee game inventory')
    if not isinstance(rows, list):
        raise ValueError('Expected a full game list')
    updated_catalog, updated_inventory = deepcopy(catalog), deepcopy(inventory)
    accepted = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        game_id = str(row.get('GameID', row.get('gameID', ''))).strip()
        name = row.get('gameName')
        if (not re.fullmatch(r'[0-9]{1,12}', game_id) or
                not isinstance(name, str) or not name.strip() or
                (row.get('RoomID') is not None and str(row['RoomID']) != str(expected_room))):
            continue
        name = name.strip()[:100]
        accepted.append(game_id)
        updated_catalog['games'].setdefault(game_id, name)
        updated_inventory['games'].setdefault(game_id, name)
    if not accepted:
        raise ValueError('No valid games for the expected iScored room')
    return updated_catalog, updated_inventory, {'valid_rows': len(accepted), 'unique_games': len(set(accepted))}
