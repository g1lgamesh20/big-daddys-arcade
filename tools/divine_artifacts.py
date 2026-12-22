"""Permanent Divine milestones: trusted ledger/history only; never infer from candidates."""
import json, sys, os
from pathlib import Path
from datetime import datetime, timezone
from collections import defaultdict
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
CATALOG={"divine_daily_500":["The Eternal Challenger",500],"divine_daily_1000":["The Immortal Challenger",1000],"divine_godslayer":["The Godslayer",500],"divine_unbroken":["Unbroken",365],"divine_golden_god":["The Golden God",100],"divine_ascended":["The Ascended Olympian",5],"divine_eternal_legion":["The Eternal Legion",250],"divine_celestial_calendar":["The Celestial Calendar",5]}
CATALOG.update(divine_father_time=['Father Time',1000],divine_grandmaster=['The Grandmaster',0])
def activate(ledger,history,scoreboard=None,now=None,journal=None,approved_rows=None,eligible_ids=None):
    if ledger.get('schema_version')!=1 or history.get('schema_version')!=1:
        raise ValueError('Invalid verified history')
    stamp=now or datetime.now(ZoneInfo('America/New_York')).isoformat()
    rows=ledger['awards']; ids={a['id'] for a in rows}
    if len(ids)!=len(rows):raise ValueError('Duplicate award IDs')
    counts=defaultdict(dict)
    for player,d in history['players'].items():
        counts[player].update(divine_daily_500=d['participation']['daily'],divine_daily_1000=d['participation']['daily'],divine_godslayer=d['championships']['daily'],divine_unbroken=d['longest_verified_streaks']['daily'],divine_eternal_legion=d['participation']['thursday'])
    gold=defaultdict(set); holidays=defaultdict(set)
    for a in rows:
        if a.get('type')=='olympic_champion' and a.get('verification_method')=='operator_confirmed_olympic_archive' and isinstance(a.get('event_year'),int):gold[a['player']].add(a['event_year'])
        if a.get('type')=='holiday_grand_slam':
            year=a.get('event_year') or a.get('holiday_year') or a.get('year')
            if str(year).isdigit():holidays[a['player']].add(str(year))
    for player,years in gold.items():counts[player]['divine_ascended']=len(years)
    for player,years in holidays.items():counts[player]['divine_celestial_calendar']=len(years)
    if scoreboard is not None:
        # A fresh successful scoreboard run is required by the caller.
        games=defaultdict(set)
        for r in scoreboard['champions']:
            if r.get('rank')==1 and str(r.get('game_id','')).isdigit() and str(r.get('score_id','')).isdigit() and r.get('player'):
                games[r['player']].add(str(r['game_id']))
        for player,game_ids in games.items():counts[player]['divine_golden_god']=len(game_ids)
    if journal is not None:
        if journal.get('schema_version')!=1 or not isinstance(journal.get('scores'),dict):
            raise ValueError('Invalid score journal')
        days=defaultdict(set)
        for sid,r in journal['scores'].items():
            if str(r.get('score_id'))!=sid or not r.get('name'):continue
            try:dt=datetime.fromisoformat(r['date'])
            except (ValueError,TypeError,KeyError):continue
            if dt.tzinfo is None:continue
            day=dt.astimezone(ZoneInfo('America/New_York')).date()
            if day.isoformat()<'2026-11-20':continue
            days[r['name']].add(day)
        for player,dates in days.items():counts[player]['divine_father_time']=len(dates)
    if approved_rows is not None:
        if not isinstance(approved_rows,list) or eligible_ids is None:raise ValueError('Missing approved game universe')
        eligible=set(map(str,eligible_ids))
        covered=defaultdict(set)
        seen=set()
        for r in approved_rows:
            sid=str(r.get('id') or '')
            game=str(r.get('game') or '')
            player=str(r.get('name') or '').strip().upper()
            if not sid.isdigit() or not player or game not in eligible:continue
            try:
                if isinstance(r.get('score'),bool) or int(r['score'])<0:continue
            except (ValueError,TypeError,KeyError):continue
            seen.add(game);covered[player].add(game)
        # Fail closed on incomplete feed; never award on an empty universe.
        if eligible and seen==eligible:
            for player,games in covered.items():
                if games==eligible:counts[player]['divine_grandmaster']=len(eligible)
    added=[]
    for player,metrics in sorted(counts.items()):
        for kind,value in metrics.items():
            name,threshold=CATALOG[kind];aid=kind+':'+player
            if kind=='divine_grandmaster':threshold=len(eligible_ids)
            if value<threshold or aid in ids:continue
            row=dict(id=aid,type=kind,name=name,player=player,date=stamp[:10],verified_at=stamp,verification_method='server_verified_divine_milestone',milestone=threshold,observed_count=value)
            rows.append(row);added.append(row);ids.add(aid)
    return added
def main():
    path=ROOT/'verified-challenge-awards.json'
    ledger=json.loads(path.read_text())
    history=json.loads((ROOT/'unified-achievement-history.json').read_text())
    scoreboard=json.loads((ROOT/'legends.json').read_text()) if '--scoreboard' in sys.argv else None
    journal=None; approved_rows=None; eligible_ids=None
    if scoreboard is not None:
        from game_eligibility import legacy_allowed_game_ids
        journal=json.loads((ROOT/'secret-score-evidence.json').read_text())
        snapshot=os.environ.get('ARCADE_APPROVED_SCORE_SNAPSHOT')
        if snapshot:
            approved_rows=json.loads(Path(snapshot).read_text())['scores']
            eligible_ids=legacy_allowed_game_ids(r['game_id'] for r in scoreboard['champions'])
    added=activate(ledger,history,scoreboard,journal=journal,approved_rows=approved_rows,eligible_ids=eligible_ids)
    if added:
        temp=path.with_suffix('.divine.tmp');temp.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n');temp.replace(path)
    print('Verified Divine artifacts:',len(added))
if __name__=='__main__':main()
