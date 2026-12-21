#!/usr/bin/env python3
"""Friday champion and Fight Club results, deduplicated by Thursday date."""
import json,os,uuid
from datetime import datetime,timedelta,timezone
from pathlib import Path
from thursday_calendar import frozen_thursday
from score_rules import score_phrase
from urllib.request import Request,urlopen
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
FEED=ROOT/'thursday-challenge.json'
STATE=ROOT/'friday-champion-notification-state.json'
NY=ZoneInfo('America/New_York')
URL='https://g1lgamesh20.github.io/big-daddys-arcade/'

def run(now=None,sender=None,fight_loader=None):
    now=(now or datetime.now(timezone.utc)).astimezone(NY)
    if now.weekday()==3 or (now.weekday()==4 and now.hour<9):return 'outside_window'
    week=(now.date()-timedelta(days=(now.weekday()-3)%7)).isoformat()
    if not FEED.exists():return 'missing_feed'
    data=json.loads(FEED.read_text(encoding='utf-8'))
    if data.get('week')!=week:return 'not_final'
    state=json.loads(STATE.read_text(encoding='utf-8')) if STATE.exists() else {'announced_weeks':[]}
    announced=state.get('announced_weeks',[])
    if week in announced:return 'already_sent'
    fight=data.get('status')=='frozen' and data.get('event')=='fight_club'
    if fight:
        if fight_loader is None:
            req=Request('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/fight-club-event',headers={'apikey':'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi','Accept':'application/json'})
            with urlopen(req,timeout=25) as response:result=json.load(response)
        else:result=fight_loader()
        if result.get('ok') is not True:raise RuntimeError('Fight Club result verification unavailable')
        event=next((e.get('record') for e in result.get('events',[]) if e.get('week')==week),None)
        if not event or event.get('status')!='completed' or not event.get('winners'):return 'not_final'
        winners=', '.join(event['winners'])
        games=', '.join(g['name'] for g in event['games'])
        title='🏆 FIGHT CLUB CHAMPION!'
        # The official record (never a bonus round) is the authority.
        label=event["event_name"]
        multiplayer=event.get("multiplayer")
        if isinstance(multiplayer,dict):
            variant=multiplayer.get("theme") or multiplayer.get("variant")
            if isinstance(variant,str) and variant.strip():label+=f" ({variant.strip()})"
        body=f'{winners} won {label} — {games}! 🥊'
    else:
        if now.weekday()!=4:return 'outside_window'
        if frozen_thursday(week):return 'frozen'
        if data.get('status')!='final':return 'not_final'
        winner=data.get('winner')
        if not isinstance(winner,dict) or not winner.get('player') or winner.get('score') is None:return 'no_winner'
        if data.get('unparseable_game_dates',0):return 'unverified_dates'
        player=str(winner['player']).strip()[:48]
        game=str(data.get('game') or '').strip()[:100]
        if not player or not game:return 'incomplete'
        score=int(winner['score'])
        title='🏆 THURSDAY NIGHT CHAMPION!'
        body=f'{player} conquered {game} with {score_phrase(data.get("game_id"), score)}! Think you can take the crown next Thursday? 👾'
    key=os.environ.get('ONESIGNAL_REST_API_KEY')
    if not key and sender is None:raise RuntimeError('Missing ONESIGNAL_REST_API_KEY')
    payload={'app_id':os.environ.get('ONESIGNAL_APP_ID','6aca5b1a-5845-489a-a739-4d979d7f7cb4'),
             'included_segments':['All'],'headings':{'en':title},'contents':{'en':body[:220]},
             'idempotency_key':str(uuid.uuid5(uuid.NAMESPACE_URL,'big-daddys-arcade:friday:'+week)),
             'url':URL+'#thursday?mode=results&date='+week}
    if sender is None:
        req=Request('https://api.onesignal.com/notifications',data=json.dumps(payload).encode('utf-8'),headers={'Authorization':'Key '+key,'Content-Type':'application/json'},method='POST')
        with urlopen(req,timeout=25) as response:result=json.load(response)
    else:result=sender(payload)
    if not result.get('id') or result.get('errors'):raise RuntimeError('OneSignal did not confirm winner notification: '+str(result))
    state['announced_weeks']=sorted(set(announced+[week]))[-52:]
    STATE.write_text(json.dumps(state,indent=2)+'\n',encoding='utf-8')
    print('Friday champion notification accepted for',week)
    return 'sent'

if __name__=='__main__':run()
