"""Official operator-recorded Olympic results, separate from iScored scores."""
import json
from pathlib import Path
from collections import defaultdict
ROOT=Path(__file__).resolve().parents[1]
CATALOG={
'olympic_champion':('Olympic Champion','🥇','legendary','Win overall Olympic gold.'),
'olympic_silver':('Silver Surfer','🥈','epic','Win overall Olympic silver.'),
'olympic_bronze':('Bronze Bomber','🥉','rare','Win overall Olympic bronze.'),
'olympic_trifecta':('Olympic Trifecta','🌈','legendary','Earn all three overall medal colors.'),
'olympic_defender':('Supreme Defender','🛡️','legendary','Win gold two consecutive years.'),
'olympic_dynasty':('Golden Dynasty','👑','legendary','Win gold three consecutive years.'),
'olympic_untouchable':('The Untouchable','💎','legendary','Reach the podium ten consecutive years.'),
'olympic_silent_assassin':('The Silent Assassin','🥷','legendary','Win overall gold without winning an individual event.'),
'olympic_clean_sweep':('Clean Sweep','🧹','legendary','Win all five individual events.'),
'olympic_perfectionist':('The Perfectionist','🎯','epic','Place in the top three in all five events.'),
'olympic_sudden_death':('Sudden Death','⚡','rare','Win a documented sudden-death tiebreaker.'),
'olympic_comeback':('Comeback Kid','🔥','epic','Be in last place after two events and finish on the podium.'),
'olympic_marksman':('Olympic Marksman','🏹','legendary','Win an individual event in five different Olympics.'),
'olympic_zero_to_hero':('From Zero to Hero','🚀','legendary','Finish last one year and win gold the next year.'),
'olympic_redemption':('Redemption','🐦‍🔥','epic','Finish last one year and earn a medal the next year.'),
'olympic_founding':('Founding Olympian','🏛️','legendary','Participate in the inaugural 2015 Olympics.'),
'olympic_ironman':('Olympic Ironman','💪','legendary','Participate in ten consecutive Olympics.'),
'olympic_eternal':('Eternal Olympian','♾️','legendary','Participate in every Olympics since 2015 (at least ten editions).'),
'olympic_stinky':('Stinky Olympian','💩','common','Finish last overall.'),
'olympic_adequacy':('Captain Adequacy','🥔','common','Finish exactly in the middle of an odd-sized field.'),
'olympic_wooden':('The Wooden Medal','🪵','rare','Finish fourth overall.'),
'olympic_toilets':('Destroyer of Toilets','🚽','epic','Finish last in all five individual events.'),
'olympic_bottom_dweller':('The Bottom Dweller','🧲','rare','Finish last overall in two consecutive Olympics.'),
}
def activate(history,ledger):
    assert history['schema_version']==ledger['schema_version']==1
    ids={a['id'] for a in ledger['awards']}
    assert len(ids)==len(ledger['awards'])
    by_player=defaultdict(list); added=[]
    def issue(player,kind,event,repeat=False,threshold=None):
        year=event['year']; day=event['date'] or str(year)
        aid=f'{kind}:{player}'+(f':{year}' if repeat else f':{threshold}' if threshold else '')
        if aid in ids:return
        name=({1:'ARCADE OLYMPIAN',3:'OLYMPIC VETERAN',5:'OLYMPIC LEGEND',10:'OLYMPIC IMMORTAL'}[threshold or 1] if kind.startswith('arcade_olympics_') else CATALOG[kind][0])
        a=dict(id=aid,type=kind,name=name,player=player,date=day,game='Arcade Olympics',event_year=year,verification_method='operator_confirmed_olympic_archive',historical_backfill=year<=2026)
        if threshold:a['milestone']=threshold
        ledger['awards'].append(a);added.append(a);ids.add(aid)
    events=sorted(history['events'],key=lambda e:e['year'])
    for e in events:
        year=e['year']; rows=e['participants']; n=len(rows)
        assert sorted(p['place'] for p in rows)==list(range(1,n+1))
        max_partial=max(sum(p['ranks'][:2]) for p in rows)
        for p in rows:
            name=p['player']; place=p['place']; ranks=p['ranks']
            if name.startswith('historical:'):continue
            prev=by_player[name]; by_player[name].append((e,p))
            issue(name,'arcade_olympics_participation',e,True)
            for threshold in (3,5,10):
                if len(prev)>=threshold:issue(name,'arcade_olympics_milestone',prev[threshold-1][0],threshold=threshold)
            def award(k,cond,repeat=False):
                if cond:issue(name,'olympic_'+k,e,repeat)
            for i,k in enumerate(('champion','silver','bronze'),1):award(k,place==i,True)
            def streak(k,pred):
                return len(prev)>=k and all(ee['year']==year-k+1+i and pred(pp) for i,(ee,pp) in enumerate(prev[-k:]))
            award('trifecta',{1,2,3}.issubset({pp['place'] for _,pp in prev}))
            award('defender',streak(2,lambda pp:pp['place']==1))
            award('dynasty',streak(3,lambda pp:pp['place']==1))
            award('untouchable',streak(10,lambda pp:pp['place']<=3))
            award('silent_assassin',place==1 and 1 not in ranks)
            award('clean_sweep',all(r==1 for r in ranks))
            award('perfectionist',all(r<=3 for r in ranks))
            award('sudden_death',name in e.get('sudden_death_winners',[]))
            award('comeback',place<=3 and sum(ranks[:2])==max_partial)
            award('marksman',sum(1 in pp['ranks'] for _,pp in prev)>=5)
            last_before=len(prev)>1 and prev[-2][0]['year']==year-1 and prev[-2][1]['place']==len(prev[-2][0]['participants'])
            award('zero_to_hero',last_before and place==1)
            award('redemption',last_before and place<=3)
            award('founding',year==2015)
            award('ironman',streak(10,lambda pp:True))
            award('eternal',year==events[-1]['year'] and year>=2024 and len(prev)==year-2015+1 and streak(len(prev),lambda pp:True))
            award('stinky',place==n)
            award('adequacy',n%2==1 and place==(n+1)//2)
            award('wooden',place==4)
            award('toilets',all(r==max(q['ranks'][i] for q in rows) for i,r in enumerate(ranks)))
            award('bottom_dweller',last_before and place==n)
    ledger['awards'].sort(key=lambda a:(a.get('date',''),a['id']))
    return added
def main():
    path=ROOT/'verified-challenge-awards.json'
    ledger=json.loads(path.read_text()); added=activate(json.loads((ROOT/'arcade-olympics-history.json').read_text()),ledger)
    if added:
        tmp=path.with_suffix('.olympics.tmp');tmp.write_text(json.dumps(ledger,indent=2,ensure_ascii=False)+'\n');tmp.replace(path)
    print('Official Olympic awards:',len(added))
if __name__=='__main__':main()
