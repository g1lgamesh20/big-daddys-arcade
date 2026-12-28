"""Read-only public milestone counts from exactly the verified trophy evidence.
No trophy issuance, notifications, raw score records, or private birthday dates.
Publish only a compact snapshot after a validated refresh.
"""
import json, os
from pathlib import Path
from collections import defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from personal_best_preview import preview
from holiday_legends_wave2 import eligible_scores, occasion_key, ALL_HOLIDAYS
from game_eligibility import allowed_game_ids
ROOT=Path(__file__).resolve().parents[1]
def longest(years):
    best=run=0
    prev=None
    for year in sorted(set(years)):
        run=run+1 if prev is not None and year==prev+1 else 1
        best=max(best,run);prev=year
    return best
def build(journal,birthdays,olympics,scoreboard,now,approved_rows=None):
    if journal.get('schema_version')!=1 or olympics.get('schema_version')!=1:
        raise ValueError('Invalid progress evidence')
    metrics=defaultdict(dict)
    for p,n in preview(journal)['counts_by_player'].items():
        metrics[p]['personal_best_milestone']=n
    day_sets=defaultdict(set)
    for sid,row in journal['scores'].items():
        if str(row.get('score_id'))!=sid or not row.get('name'):continue
        dt=datetime.fromisoformat(row['date'])
        if dt.tzinfo is None:continue
        day=dt.astimezone(ZoneInfo('America/New_York')).date()
        if day.isoformat()>='2026-11-20' and dt<=now:day_sets[row['name']].add(day)
    for p,days in day_sets.items():metrics[p]['divine_father_time']=len(days)
    holidays=defaultdict(set); bdays=defaultdict(set); types=defaultdict(set)
    year=max(2027,now.astimezone(ZoneInfo('America/New_York')).year)
    for p,when,sid,row,points,event,is_olympics in eligible_scores(journal,now,birthdays):
        if not event:continue
        kind,_,y=event
        holidays[p].add(occasion_key(when.date(),kind,y))
        if kind=='holiday_birthday':bdays[p].add(y)
        elif y==year and kind in ALL_HOLIDAYS:types[p].add(kind)
    for p,events in holidays.items():metrics[p]['holiday_milestone']=len(events)
    for p,years in bdays.items():metrics[p].update(birthday_milestone=len(years),birthday_streak=longest(years))
    for p,kinds in types.items():metrics[p]['holiday_grand_slam']=len(kinds)
    olympic_rows=defaultdict(list)
    for e in olympics['events']:
        for row in e['participants']:
            if not row['player'].startswith('historical:'):
                olympic_rows[row['player']].append((e['year'],row,len(e['participants'])))
    for p,events in olympic_rows.items():
        rows=[(y,row,n) for y,row,n in events]
        medals={r['place'] for _,r,_ in rows if r['place']<=3}
        metrics[p].update(
            olympic_trifecta=len(medals),
            olympic_gold_streak=longest(y for y,r,_ in rows if r['place']==1),
            olympic_untouchable=longest(y for y,r,_ in rows if r['place']<=3),
            olympic_marksman=sum(1 in r['ranks'] for _,r,_ in rows),
            olympic_participation_streak=longest(y for y,_,_ in rows),
            olympic_bottom_dweller=longest(y for y,r,n in rows if r['place']==n),
            olympic_clean_sweep=max(sum(rank==1 for rank in r['ranks']) for _,r,_ in rows),
            olympic_perfectionist=max(sum(rank<=3 for rank in r['ranks']) for _,r,_ in rows),
        )
    gold=defaultdict(set)
    for row in scoreboard['champions']:
        if row.get('rank')==1 and str(row.get('game_id','')).isdigit() and str(row.get('score_id','')).isdigit() and row.get('player'):
            gold[row['player']].add(str(row['game_id']))
    for p,games in gold.items():metrics[p]['divine_golden_god']=len(games)
    targets={'holiday_grand_slam':len(ALL_HOLIDAYS)}
    # Same eligible universe and approved-score checks as divine_artifacts.activate.
    # Do not infer participation from the top-score-only public leaderboard.
    if approved_rows is not None:
        eligible=allowed_game_ids(r['game_id'] for r in scoreboard['champions'])
        games=defaultdict(set); seen=set()
        for r in approved_rows:
            sid=str(r.get('id') or '');game=str(r.get('game') or '');p=str(r.get('name') or '').strip().upper()
            if not sid.isdigit() or not p or game not in eligible:continue
            try:
                if isinstance(r.get('score'),bool) or int(r['score'])<0:continue
            except (ValueError,TypeError,KeyError):continue
            seen.add(game);games[p].add(game)
        if eligible and seen==eligible:
            targets['divine_grandmaster']=len(eligible)
            for p,gids in games.items():metrics[p]['divine_grandmaster']=len(gids)
    return {'schema_version':1,'holiday_year':year,'targets':targets,'players':dict(sorted(metrics.items()))}
def main():
    read=lambda p:json.loads((ROOT/p).read_text(encoding='utf8'))
    snapshot=os.environ.get('ARCADE_APPROVED_SCORE_SNAPSHOT')
    rows=json.loads(Path(snapshot).read_text())['scores'] if snapshot else None
    output=build(read('secret-score-evidence.json'),read('player-birthdays.json'),read('arcade-olympics-history.json'),read('legends.json'),datetime.now(timezone.utc),rows)
    path=ROOT/'trophy-progress.json';tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(output,indent=2,sort_keys=True)+'\n',encoding='utf8');tmp.replace(path)
    print('Published verified display-only milestone counters for',len(output['players']),'players.')
if __name__=='__main__':main()
