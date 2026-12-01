#!/usr/bin/env python3
"""Preview additive iScored room inventory and logo synchronization; never write."""
import argparse
import json
import sys
from pathlib import Path
from urllib.request import Request, urlopen
from import_game_logos import merge as merge_logos, rows_from
from sync_game_catalog import merge_full_game_list

ROOT = Path(__file__).resolve().parents[1]
ROOM = 1118
URL = 'https://www.iscored.info/roomCommands.php?c=getAllGamesAndScores&roomID=1118'

def load_records(source=None):
    if source:
        raw = Path(source).read_text(encoding='utf-8')
    else:
        request = Request(URL, headers={'User-Agent':'BigDaddysArcade-CatalogSync/1.0', 'Accept':'application/json'})
        with urlopen(request, timeout=25) as response:
            if response.status != 200:
                raise ValueError(f'iScored returned HTTP {response.status}')
            raw_bytes = response.read(5_000_001)
            if len(raw_bytes) > 5_000_000:
                raise ValueError('iScored response exceeds safety limit')
            raw = raw_bytes.decode('utf-8-sig')
    rows = rows_from(json.loads(raw))
    if len(rows) < 10:
        raise ValueError('Suspiciously small game list; refusing update')
    for row in rows:
        if not isinstance(row, dict) or str(row.get('RoomID')) != str(ROOM):
            raise ValueError('Missing or unexpected RoomID in iScored response')
    return rows

def reconcile(rows, catalog, inventory, logos):
    new_catalog, new_inventory, report = merge_full_game_list(catalog, inventory, rows, expected_room=ROOM)
    new_logos, logo_report = merge_logos(logos, rows, expected_room=ROOM)
    report.update({
        'source_games': len(rows),
        'catalog_added': len(new_catalog['games']) - len(catalog['games']),
        'inventory_added': len(new_inventory['games']) - len(inventory['games']),
        'logo_added_or_changed': logo_report['changed'],
        'logo_missing': logo_report['missing_logo'],
        'logo_invalid': logo_report['invalid'],
        'logo_other_room': logo_report['other_room'],
    })
    if report['unique_games'] < 10 or logo_report['valid_games'] < 10:
        raise ValueError('Unusable iScored response; refusing update')
    return new_catalog, new_inventory, new_logos, report

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', help='Local raw JSON instead of network fetch')
    args = parser.parse_args()
    paths = [ROOT / x for x in ('monthly-game-catalog.json', 'marquee-game-inventory.json', 'game-logo-map.json')]
    try:
        rows = load_records(args.source)
        originals = [json.loads(path.read_text(encoding='utf-8')) for path in paths]
        updated = reconcile(rows, *originals)
        print(json.dumps(updated[-1], indent=2))
        print('DRY RUN: no files modified, no notifications sent')
    except (OSError, ValueError, KeyError, UnicodeError) as exc:
        print(f'Catalog sync refused: {exc}', file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()
