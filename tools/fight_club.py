"""Fight Club weekly replacement and attendance selection. Decisions persist in Thursday state."""
from datetime import date
from pathlib import Path
import json,random
ROOT=Path(__file__).resolve().parents[1]
CONFIG=ROOT/'fight-club-config.json'
START=date(2027,1,7)
PREFERRED={2:'mortal_kombat',3:'king',4:'tag_team',5:'boss_raid',6:'three_lives',7:'boss_raid',8:'mortal_kombat',9:'three_lives',10:'relay',11:'boss_raid',12:'relay',13:'king',14:'tag_team',15:'relay'}
ALTERNATIVE={2:'king',3:'boss_battle',4:'mortal_kombat',5:'king',6:'tag_team',7:'king',8:'tag_team',9:'boss_raid',10:'tag_team',11:'king',12:'tag_team',13:'boss_raid',14:'relay',15:'boss_raid'}
LABELS={'mortal_kombat':'Mortal Kombat','king':'King of the Arcade','tag_team':'Mystery Tag Team','boss_raid':'Boss Raid','three_lives':'Three Lives, Three Legends','relay':'Arcade Relay','boss_battle':'Boss Battle'}
def config():
    return json.loads(CONFIG.read_text()) if CONFIG.exists() else {'enabled':False}
def probability(weeks):
    return 0 if weeks<8 else .05 if weeks<13 else .10 if weeks<18 else .20 if weeks<22 else .35 if weeks<26 else 1
def decide(week,state,cfg,rng=random.SystemRandom()):
    key=week.isoformat()
    history=state.setdefault('fight_club_history',{})
    if key in history:return True
    if key in state.get('weeks',{}):return False
    if not cfg.get('enabled') or key in cfg.get('blackout_dates',[]):return False
    # Only the explicitly approved 2026 launch date may precede the random draw.
    forced=key==cfg.get('force_date')
    if week<START and not (forced and key=='2026-12-17'):return False
    past=sorted(date.fromisoformat(d) for d in history if d<key)
    if sum(d.year==week.year for d in past)>=4:return False
    gap=(week-max(START,past[-1] if past else START)).days//7
    # Force is subject to the annual cap and blackout restrictions.
    if not forced and rng.random()>=probability(gap):return False
    history[key]={'attendance':None,'event_id':None}
    return True
def reveal(record,attendance,history,rng=random.SystemRandom()):
    if record.get('event_id'):return record
    if attendance not in PREFERRED:raise ValueError('Attendance must be 2–15')
    choices=[PREFERRED[attendance],ALTERNATIVE[attendance]]
    weights=[3,1]
    prior=[r.get('event_id') for r in history.values() if r is not record and r.get('event_id')]
    if prior and prior[-1] in choices:weights[choices.index(prior[-1])]=1
    event=rng.choices(choices,weights=weights,k=1)[0]
    record.update(attendance=attendance,event_id=event,event_name=LABELS[event])
    return record

POOL=ROOT/'fight-club-game-pools.json'
def roster():
    data=json.loads((ROOT/'legends.json').read_text())
    return {str(x['player']).strip().upper() for x in data['standings'] if x.get('player')}
def begin(record,players,history,rng=random.SystemRandom(),allowed=None,pools=None):
    players=[p.strip().upper() for p in players]
    if record.get('participants'):
        if set(players)!=set(record['participants']):raise ValueError('Attendance already locked')
        return record
    if record.get('event_id'):raise ValueError('Legacy count-only reveal already locked')
    if len(players)!=len(set(players)) or not 2<=len(players)<=15 or not set(players)<= (roster() if allowed is None else allowed):raise ValueError('Select 2–15 distinct roster players')
    reveal(record,len(players),history,rng)
    event=record['event_id']
    pool=(json.loads(POOL.read_text())['pools'] if pools is None else pools)[event]
    if pools is None:
        from game_eligibility import allowed_game_ids
        allowed_games=allowed_game_ids([g['id'] for g in pool],'fight_club')
        pool=[g for g in pool if str(g['id']) in allowed_games]
    if not pool:raise ValueError('No eligible games')
    order=players[:];rng.shuffle(order)
    teams=[];boss=None
    size=3 if event=='three_lives' or (event=='relay' and len(players)%3==0) else 2
    if event in ('three_lives','relay','tag_team'):
        if len(players)%size:raise ValueError('Uneven teams')
        teams=[{'id':'team'+str(i//size+1),'players':order[i:i+size]} for i in range(0,len(order),size)]
    elif event in ('boss_battle','boss_raid'):boss=order[0]
    games=rng.sample(pool,size if event=='relay' else 1)
    record.update(participants=players,order=order,teams=teams,boss=boss,games=games,status='open')
    if event=='boss_raid':record['boss_hp']=max(1,len(players)-4);record['shared_lives']=3
    if event=='mortal_kombat':record['bracket']=[order[i:i+2] for i in range(0,len(order),2)]
    return record
def winner_options(record):
    if record.get('teams'):return {x['id']:x['players'] for x in record['teams']}
    if record.get('event_id')=='boss_raid':
        boss=record['boss'];return {'boss':[boss],'challengers':[p for p in record['order'] if p!=boss]}
    return {p:[p] for p in record.get('participants',[])}
def finish(record,winner):
    if not record.get('participants'):raise ValueError('Select attendance first')
    options=winner_options(record)
    if winner not in options:raise ValueError('Invalid winning player or team')
    if record.get('status')=='completed':
        if winner!=record.get('winner'):raise ValueError('Result already finalized')
        return record
    record.update(status='completed',winner=winner,winners=options[winner])
    return record
