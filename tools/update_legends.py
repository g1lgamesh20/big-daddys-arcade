#!/usr/bin/env python3
"""Build sanitized public scoreboard from read-only iScored API.
No emails, internal IDs, or raw API payload are written to GitHub Pages.
PAPA calculation is an approximation pending verification of iScored tie/rank rules.
"""
import json
import hashlib
import os
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.request import Request, urlopen
from score_rules import better, rank_key, numeric, public_fields, require_known

URL = os.environ.get('ISCORED_READ_URL', 'https://www.iScored.info/api/G1LGAMESH/getAllScores')
OUTPUT = Path(__file__).resolve().parents[1] / 'legends.json'
STATE = OUTPUT.with_name('medal-state.json')
FEED = OUTPUT.with_name('medals.json')
RECORDS = OUTPUT.with_name('arcade-records.json')
DAILY = OUTPUT.with_name('daily-champion.json')
DAILY_HISTORY = OUTPUT.with_name('daily-champion-history.json')

def papa_points(rank):
    if rank == 1: return 100
    if rank == 2: return 90
    return max(0, 88 - rank)  # 3rd=85, 4th=84, ..., 88th=0

def build(raw):
    if not isinstance(raw, dict) or not isinstance(raw.get('scores'), list):
        raise ValueError('Unexpected iScored response: missing scores array')
    by_game = {}
    valid = []
    for row in raw['scores']:
        if not isinstance(row, dict): continue
        player = str(row.get('name') or '').strip().upper()[:48]
        game = str(row.get('gameName') or '').strip()[:100]
        game_id = row.get('game')
        score = row.get('score')
        date = str(row.get('date') or '')
        if not player or not game or game_id is None or isinstance(score, bool): continue
        try: score = int(score)
        except (ValueError, TypeError): continue
        if score < 0 or not numeric(game_id): continue
        record = {'player':player, 'game':game, 'game_id':str(game_id), 'score':score, 'date':date, 'score_id':str(row.get('id') or ''), **public_fields(game_id, score)}
        valid.append(record)
        key = (str(game_id), player)
        if key not in by_game or better(game_id, score, by_game[key]['score']):
            by_game[key] = record
    games = {}
    for row in by_game.values(): games.setdefault(row['game_id'], []).append(row)
    champions = []
    per_player = {}
    for group in games.values():
        # Competition ranking: ties share rank; next rank skips positions.
        group.sort(key=lambda x:(rank_key(x['game_id'],x['score']),x['player']))
        last_score = None
        rank = 0
        for i, row in enumerate(group):
            if row['score'] != last_score: rank = i+1
            last_score = row['score']
            per_player.setdefault(row['player'], []).append(papa_points(rank))
            if rank == 1: champions.append({**row, 'rank':1})
    # Current medal positions across all games (not lifetime medal alerts).
    game_details = {player: [] for player in per_player}
    podium_counts = {player: {'gold': 0, 'silver': 0, 'bronze': 0} for player in per_player}
    for group in games.values():
        group.sort(key=lambda x: (rank_key(x['game_id'],x['score']), x['player']))
        prior_score = None
        rank = 0
        for i, row in enumerate(group):
            if row['score'] != prior_score:
                rank = i + 1
            prior_score = row['score']
            game_details[row['player']].append({'game': row['game'], 'game_id': row['game_id'], 'rank': rank, 'competitors': len(group)})
            if rank in (1, 2, 3):
                podium_counts[row['player']][('gold', 'silver', 'bronze')[rank - 1]] += 1
    standings = [{'player':player,'points':sum(sorted(points,reverse=True)[:1000]),
                  'games':len(points), **podium_counts[player]}
                 for player,points in per_player.items()]
    standings.sort(key=lambda x:(-x['points'],-x['games'],x['player']))
    recent = sorted(valid,key=lambda x:x['date'],reverse=True)[:12]
    champions.sort(key=lambda x:(x['game'].casefold(),x['player']))
    # Aggregate only public scoreboard ranks, not raw submissions or guessed play time.
    try:
        tag_data = json.loads(OUTPUT.with_name('iscored-game-tags.json').read_text(encoding='utf-8'))
        categories = tag_data.get('games', {}) if isinstance(tag_data, dict) else {}
        if not isinstance(categories, dict): categories = {}
    except (OSError, ValueError):
        categories = {}
    summary = {}
    for player, rows in game_details.items():
        coverage = {}
        for row in rows:
            tag = categories.get(row['game_id'], {})
            category = str(tag.get('category') or 'Uncategorized') if isinstance(tag, dict) else 'Uncategorized'
            coverage[category] = coverage.get(category, 0) + 1
        strongest = sorted(rows, key=lambda r:(r['rank'], -r['competitors'], r['game'].casefold(), r['game_id']))[:8]
        summary[player] = {'categories': coverage, 'strongest': strongest}
    return {'updated_at':datetime.now(timezone.utc).isoformat(),
            'source':'iScored public read API',
            'scoring_note':'PAPA-style estimate: top 1000 games per player; one best score per player per game; competition ties. iScored may handle ties differently.',
            'standings':standings,
            'player_game_stats':summary,
            'champions':champions,
            'entries': [{'kind':'champion',**row} for row in champions] + [{'kind':'recent',**row} for row in recent],
            'total_games':len(games),'total_players':len(per_player)}


def update_daily_champion(champions, updated_at):
    """Persist daily game IDs; preselect tomorrow so midnight ET needs no Action run."""
    today = datetime.now(ZoneInfo('America/New_York')).date()
    existing = {}
    if DAILY.exists():
        try:
            old = json.loads(DAILY.read_text(encoding='utf-8'))
            existing = {item['date']:item for item in old.get('days', [])
                        if isinstance(item, dict) and isinstance(item.get('date'), str)
                        and isinstance(item.get('game_id'), str)}
        except (ValueError, OSError, TypeError):
            existing = {}
    # One entry per game ID, not per tied first-place player.
    eligible = {str(row['game_id']):row['game'] for row in champions
                if str(row.get('game', '')).strip().casefold() != 'test game'}
    from game_eligibility import allowed_game_ids
    selectable = allowed_game_ids(eligible.keys(), 'daily')
    if not selectable:
        print('No eligible daily games; preserving existing daily champion feed')
        return
    days = []
    previous = existing.get((today-timedelta(days=1)).isoformat())
    if previous and previous['game_id'] in eligible:
        days.append(previous)
    for offset in (0, 1):
        date = (today+timedelta(days=offset)).isoformat()
        prior = existing.get(date)
        avoid = days[-1]['game_id'] if days else None
        if prior and prior['game_id'] in eligible and (offset == 0 or prior['game_id'] in selectable):
            # Preserve valid announced selections, but repair removed games and repeats.
            chosen = {**prior, 'game':eligible[prior['game_id']]}
        else:
            choices = sorted(k for k in selectable if k != avoid)
            if not choices:  # Only one game available; repeating is unavoidable.
                choices = sorted(selectable)
            # Stable selection, independent of score order or runtime hash seeds.
            digest = hashlib.sha256(('BigDaddysArcade:'+date).encode()).digest()
            game_id = choices[int.from_bytes(digest[:8], 'big') % len(choices)]
            chosen = {'date':date, 'game_id':game_id, 'game':eligible[game_id]}
        days.append(chosen)
    DAILY.write_text(json.dumps({'updated_at':updated_at, 'timezone':'America/New_York',
                                 'days':days},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    # Keep announced Daily selections permanently for delayed score approvals.
    history = json.loads(DAILY_HISTORY.read_text(encoding='utf-8')) if DAILY_HISTORY.exists() else {
        'schema_version':1,'days':[]}
    if history.get('schema_version')!=1 or not isinstance(history.get('days'),list):
        raise ValueError('Invalid permanent daily challenge history')
    archived={}
    for item in history['days']:
        if not isinstance(item,dict) or not isinstance(item.get('date'),str) or not isinstance(item.get('game_id'),str):
            raise ValueError('Invalid archived Daily challenge selection')
        date=item['date']
        if date in archived and archived[date]['game_id']!=item['game_id']:
            raise ValueError('Conflicting archived Daily challenge game')
        archived[date]=item
    for item in days:
        # Only archive dates after they started, never speculative tomorrow.
        if item['date'] > today.isoformat():continue
        prior=archived.get(item['date'])
        if prior and prior['game_id']!=item['game_id']:
            # An already announced choice cannot silently change.
            raise ValueError('Daily game selection changed after archive; investigate manually')
        archived.setdefault(item['date'],item)
    DAILY_HISTORY.write_text(json.dumps({
        'schema_version':1,'timezone':'America/New_York',
        'days':[archived[k] for k in sorted(archived)]
    },ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


def build_podium(rows):
    groups = {}
    for row in rows:
        if not isinstance(row, dict): continue
        name = str(row.get('name') or '').strip().upper()[:48]
        game = str(row.get('gameName') or '').strip()[:100]
        game_id = row.get('game')
        sid = row.get('id')
        try: score = int(row.get('score'))
        except (TypeError, ValueError): continue
        if not name or not game or game_id is None or sid is None or score < 0 or isinstance(row.get('score'),bool) or not numeric(game_id): continue
        key = (str(game_id), name)
        candidate = {'id':str(sid),'player':name,'game':game,'game_id':str(game_id),'score':score,'date':str(row.get('date') or ''), **public_fields(game_id, score)}
        if key not in groups or better(game_id, score, groups[key]['score']) or (score == groups[key]['score'] and candidate['date'] > groups[key]['date']):
            groups[key] = candidate
    per_game = {}
    for entry in groups.values(): per_game.setdefault(entry['game_id'], []).append(entry)
    podium = []
    for entries in per_game.values():
        entries.sort(key=lambda x:(rank_key(x['game_id'],x['score']), x['player']))
        prev = None
        rank = 0
        for i, entry in enumerate(entries):
            if entry['score'] != prev: rank = i+1
            prev = entry['score']
            if rank <= 3: podium.append({**entry,'rank':rank,'medal':('gold','silver','bronze')[rank-1]})
    return podium


def points_history(result, previous):
    """Capture actual latest Eastern-day points; retain an eight-day comparison window."""
    observed = datetime.fromisoformat(result['updated_at']).astimezone(ZoneInfo('America/New_York')).date()
    today = observed.isoformat()
    first = (observed - timedelta(days=7)).isoformat()
    existing = previous.get('points_history', {})
    history = {k: v for k, v in existing.items() if isinstance(k, str) and first <= k <= today and isinstance(v, dict)} if isinstance(existing, dict) else {}
    history[today] = {r['player']: r['points'] for r in result['standings']}
    return history

def main():
    req = Request(URL,headers={'User-Agent':'BigDaddysArcadeLegends/1.7','Accept':'application/json'})
    from iscored_fetch_retry import read_scores
    raw = read_scores(req, opener=urlopen)
    try:
        require_known(raw['scores'])
    except ValueError:
        from sync_iscored_inventory import sync
        from score_rules import catalog
        sync()
        catalog.cache_clear()
        require_known(raw['scores'])
    # Reuse this successfully fetched snapshot for the evidence journal in the
    # same Actions job. Store only in runner temp, never in the public repository.
    snapshot = os.environ.get('ARCADE_APPROVED_SCORE_SNAPSHOT')
    if snapshot:
        target = Path(snapshot)
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name(target.name + '.tmp')
        temporary.write_text(json.dumps(raw), encoding='utf-8')
        os.replace(temporary, target)
    from sync_game_catalog import sync_games
    sync_games(raw['scores'])
    result = build(raw)
    if not result['entries']: raise RuntimeError('No valid scores; preserving previous scoreboard')
    # Rank each player's single best score per game, not all their submissions.
    # Bootstrap without notifications; only newly observed score IDs can alert.
    podium = build_podium(raw['scores'])
    all_ids = {str(row.get('id')) for row in raw['scores'] if isinstance(row,dict) and row.get('id') is not None}
    if STATE.exists():
        state = json.loads(STATE.read_text(encoding='utf-8'))
        known = set(str(x) for x in state.get('known_ids',[]))
        prior = json.loads(FEED.read_text(encoding='utf-8')) if FEED.exists() else {'alerts':[]}
        alerts = [entry for entry in podium if entry['id'] not in known]
        alerts.sort(key=lambda x:(x['date'],x['id']),reverse=True)
        # Retain past alerts; do not re-announce previously observed IDs.
        old = [a for a in prior.get('alerts',[]) if isinstance(a,dict)]
        seen = set()
        combined = []
        for alert in alerts + old:
            if alert.get('id') in seen: continue
            seen.add(alert.get('id'))
            combined.append(alert)
        combined = combined[:100]
        # Preserve IDs even if an old score disappears from the API.
        # Otherwise a later reappearance could create a duplicate alert.
        all_ids.update(known)
    else:
        combined = []  # Initial run is a quiet baseline.
    # Separate Golden Encore trophies from Gold medal counts/notifications.
    # Only newly observed score IDs improving a prior observed Gold qualify.
    # Run BEFORE medal-state.json advances known_ids, so repeat syncs are safe.
    # Record observed Gold holder changes before advancing known score IDs.
    # This journal never issues awards or notifications.
    from gold_holder_history import sync as sync_gold_holder_history
    sync_gold_holder_history(raw['scores'], known if STATE.exists() else all_ids)
    from treasure_hunter_state import sync as sync_treasure_hunter
    sync_treasure_hunter(raw['scores'])
    from golden_encore import sync as sync_golden_encore
    sync_golden_encore(raw['scores'], known if STATE.exists() else all_ids)
    # Independent, permanent first-place history. Preserve every recorded gold event.
    # Bootstrap from previously observed gold medal alerts; never call baseline scores NEW.
    previous_records = json.loads(RECORDS.read_text(encoding='utf-8')) if RECORDS.exists() else {}
    history = [r for r in previous_records.get('records', []) if isinstance(r, dict)]
    gold_events = [a for a in combined if a.get('rank') == 1 and a.get('medal') == 'gold']
    seen_record_ids = {str(r.get('id')) for r in history}
    for event in gold_events:
        if str(event['id']) not in seen_record_ids:
            history.append({**event, 'record_type': 'new_first_place'})
            seen_record_ids.add(str(event['id']))
    # On first installation, if there is no historic gold event, retain a
    # clearly labeled current champion as a non-new fallback, avoiding an empty slide.
    if not history:
        candidates = [p for p in podium if p['rank'] == 1]
        if candidates:
            best = max(candidates, key=lambda p:(p['date'],p['id']))
            history.append({**best, 'record_type': 'baseline_champion'})
    history.sort(key=lambda r:(str(r.get('date','')), str(r.get('id',''))), reverse=True)
    RECORDS.write_text(json.dumps({'updated_at':result['updated_at'], 'records':history}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    # Keep a durable ID set so records don't generate duplicate notifications.
    # Existing records are baseline on the very first run; later runs alert only
    # when a newly observed score currently holds a top-three game position.
    STATE.write_text(json.dumps({'known_ids':sorted(all_ids)},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    FEED.write_text(json.dumps({'updated_at':result['updated_at'],'alerts':combined},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    update_daily_champion(result['champions'], result['updated_at'])
    # Keep the locked Daily Gold target fresh in the existing 15-minute
    # scoreboard refresh, instead of relying only on the two-hour award job.
    # The collector only snapshots FUTURE dates and cannot reconstruct an
    # already-started challenge's original starting champion.
    from generous_approval_credits import capture_daily_baselines,load as load_award_state,BASELINES
    now=datetime.now(timezone.utc)
    prior_baselines=load_award_state('daily-champion-baselines.json',{})
    next_baselines=capture_daily_baselines(
        raw['scores'],
        load_award_state('daily-champion-history.json',{'days':[]}),
        load_award_state('daily-champion.json',{'days':[]}),
        prior_baselines,now)
    if next_baselines!=prior_baselines:
        BASELINES.write_text(json.dumps(next_baselines,indent=2)+'\n',encoding='utf-8')
        print('Refreshed future Daily Champion baseline snapshots before midnight ET')
    try:
        previous = json.loads(OUTPUT.read_text(encoding='utf-8')) if OUTPUT.exists() else {}
        if not isinstance(previous, dict): previous = {}
    except (OSError, ValueError):
        previous = {}  # Missing history must never prevent a successful score refresh.
    result['points_history'] = points_history(result, previous)
    OUTPUT.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Updated',result['total_games'],'games and',result['total_players'],'players')
if __name__=='__main__': main()
