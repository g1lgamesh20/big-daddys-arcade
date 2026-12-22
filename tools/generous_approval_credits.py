#!/usr/bin/env python3
"""Generous, explicitly opt-in iScored approval-window challenge credits.

The public feed includes scores only AFTER iScored operator approval; the
public score date behaves as approval time, not original submission time.
Operator policy prefers crediting borderline approvals to denying attendance.
An approval in [event start, event end + grace] is ACCEPTED as a policy proxy,
not proof of original play time. This can credit late/early submissions.
Never silently rewrite existing awards, alter score medals, or send pushes.
"""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from verify_challenge_award import issue_daily_milestones
from unified_milestone_awards import issue as issue_other_milestones
from thursday_calendar import frozen_thursday

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'verified-challenge-awards.json'
AUDIT=ROOT/'approval-window-credit-report.json'
BASELINES=ROOT/'daily-champion-baselines.json'
MONTHLY_ARCHIVE=ROOT/'published-monthly-challenge-history.json'
NY=ZoneInfo('America/New_York')
# Observed Nov 18 API timestamps were one hour behind ET; Central is a
# *working assumption*, NOT a proven iScored timezone contract.
SOURCE=ZoneInfo('America/Chicago')
GRACE_HOURS={'daily':24,'thursday':24,'monthly':24}
START={'daily':'2026-11-16','thursday':'2026-11-12','monthly':'2026-12-01'}

def load(filename,default):
    path=ROOT/filename
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else default

def approval_time(raw):
    if not raw:return None
    value=str(raw).strip()
    try:
        dt=datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError:
        dt=None
        for fmt in ('%m/%d/%Y %I:%M:%S %p','%m/%d/%Y %I:%M %p',
                    '%Y-%m-%d %H:%M:%S','%Y-%m-%d %H:%M'):
            try:dt=datetime.strptime(value,fmt);break
            except ValueError:pass
    if dt is None:return None
    if dt.tzinfo is None:dt=dt.replace(tzinfo=SOURCE)
    return dt.astimezone(NY)

def scheduled(daily_archive,daily_live,thursday_state,monthly_public,baselines=None,monthly_archive=None):
    events={}
    for packet in (daily_archive,daily_live):
        for entry in packet.get('days',[]):
            if not isinstance(entry,dict):continue
            day=entry.get('date')
            gid=str(entry.get('game_id') or '')
            if not isinstance(day,str) or day<START['daily'] or not gid:continue
            try:date=datetime.strptime(day,'%Y-%m-%d')
            except ValueError:continue
            if (old:=events.get(('daily',day))) and old['game_id']!=gid:
                raise ValueError('Daily game selection changed: '+day)
            previous=events.get(('daily',day),{})
            locked=(baselines or {}).get(day,{})
            baseline=(entry.get('starting_champion_score')
                     if type(entry.get('starting_champion_score')) is int
                     else locked.get('starting_champion_score') if locked.get('game_id')==gid
                     else previous.get('starting_champion_score'))
            events[('daily',day)]={'game_id':gid,'game':str(entry.get('game') or previous.get('game') or ''),
                'starting_champion_score':baseline,
                'starting_champion_observed_at':locked.get('observed_at') if locked.get('game_id')==gid else previous.get('starting_champion_observed_at'),
                'starting_champion_evidence':locked.get('evidence') if locked.get('game_id')==gid else previous.get('starting_champion_evidence')}
    for day,entry in thursday_state.get('weeks',{}).items():
        if day<START['thursday'] or not isinstance(entry,dict):continue
        gid=str(entry.get('game_id') or '')
        try:d=datetime.strptime(day,'%Y-%m-%d')
        except ValueError:continue
        if d.weekday()!=3 or not gid or frozen_thursday(day):continue
        events[('thursday',day)]={'game_id':gid,'game':str(entry.get('game') or '')}
    # Only PUBLICLY REVEALED monthly games may be scanned. Sealed selection is
    # never inspected, logged, or matched before the 9 AM reveal.
    if isinstance(monthly_public,dict) and monthly_public.get('status')=='provisional':
        month=monthly_public.get('month')
        gid=str(monthly_public.get('game_id') or '')
        if isinstance(month,str) and len(month)==7 and month>=START['monthly'][:7] and gid:
            try:date=datetime.strptime(month+'-01','%Y-%m-%d')
            except ValueError:pass
            else:events[('monthly',month+'-01')]={'game_id':gid,
                    'game':str(monthly_public.get('game') or ''),
                    'starting_record':monthly_public.get('starting_record'),
                    'benchmark':monthly_public.get('benchmark')}
    # Preserve previously REVEALED monthly games across calendar rollovers.
    # This archive contains no sealed/private game selections.
    if monthly_archive:
        for month,entry in monthly_archive.get('months',{}).items():
            gid=str(entry.get('game_id') or '')
            if not isinstance(month,str) or len(month)!=7 or month<START['monthly'][:7] or not gid:continue
            try:datetime.strptime(month+'-01','%Y-%m-%d')
            except ValueError:continue
            key=('monthly',month+'-01')
            if key in events and events[key]['game_id']!=gid:
                raise ValueError('Revealed monthly game conflict: '+month)
            events[key]={'game_id':gid,'game':str(entry.get('game') or ''),
                         'starting_record':entry.get('starting_record'),
                         'benchmark':entry.get('benchmark')}
    return events

def capture_monthly_reveals(public,previous):
    """Append immutable PUBLIC monthly reveal identity; never read sealed pool."""
    out=json.loads(json.dumps(previous))
    if out.get('schema_version')!=1 or not isinstance(out.get('months'),dict):
        raise ValueError('Invalid published monthly archive')
    if not isinstance(public,dict) or public.get('status')!='provisional':
        return out
    month=public.get('month')
    gid=str(public.get('game_id') or '')
    if not isinstance(month,str) or len(month)!=7 or month<START['monthly'][:7] or not gid:
        return out
    try:datetime.strptime(month+'-01','%Y-%m-%d')
    except ValueError:return out
    # Starting record and 75% target are public ONLY after the 9 AM reveal.
    # A previously published target cannot be silently rewritten.
    record=public.get('starting_record')
    benchmark=public.get('benchmark')
    if record is None and benchmark is None:
        # Preserve the older game-only public archive format. It cannot
        # support Beat the Average until a genuine benchmark is published.
        pass
    elif (type(record) is not int or record<0 or
          type(benchmark) is not int or benchmark!=(record*3+3)//4):
        # A revealed feed that supplies a target must be internally valid.
        # Never silently strip an inconsistent target and bypass the archive
        # immutability guard (or overwrite a previously published benchmark).
        raise ValueError('Invalid published Game of the Month benchmark: '+month)
    entry={'game_id':gid,'game':str(public.get('game') or ''),
           'source':'already_public_monthly-challenge-live.json'}
    if record is not None:
        entry.update({'starting_record':record,'benchmark':benchmark})
    previous_entry=out['months'].get(month)
    if previous_entry and previous_entry['game_id']!=gid:
        raise ValueError('Published Game of the Month changed: '+month)
    if previous_entry:
        for k in ('starting_record','benchmark'):
            if k in previous_entry and k in entry and previous_entry[k]!=entry[k]:
                raise ValueError('Published Game of the Month target changed: '+month)
        # Fill missing target only from an already publicly revealed feed.
        for k in ('starting_record','benchmark'):
            if k in entry and k not in previous_entry:
                previous_entry[k]=entry[k]
    else:
        out['months'][month]=entry
    return out

from score_rules import better, best_score, rank_key, numeric, valid_baseline, signature, ascending

def capture_daily_baselines(rows,archive,live,previous,now):
    """Snapshot tomorrow's starting champion BEFORE midnight, never retroactively.

    Repeat pre-midnight snapshots to get the latest available approved #1.
    Existing days are frozen when their local start passes. No secret games.
    """
    out=json.loads(json.dumps(previous))
    for (kind,day),event in scheduled(archive,live,{'weeks':{}},{},{}).items():
        if kind!='daily':continue
        begin=datetime.strptime(day,'%Y-%m-%d').replace(tzinfo=NY)
        if not now.astimezone(NY)<begin:continue
        gid=event['game_id']
        if not numeric(gid):continue
        eligible=[]
        for row in rows:
            if not isinstance(row,dict) or str(row.get('game') or '')!=gid:continue
            when=approval_time(row.get('date'))
            if when is None or when>now.astimezone(NY) or when>=begin:continue
            try:score=int(row.get('score'))
            except (TypeError,ValueError):continue
            if score<0 or isinstance(row.get('score'),bool):continue
            eligible.append(score)
        if not eligible:continue
        existing=out.get(day)
        if existing and existing.get('game_id')!=gid:
            # This loop is strictly pre-start. Allow a replacement only when the
            # previously preselected game is no longer eligible under iScored tags.
            from game_eligibility import allowed_game_ids
            if existing.get('game_id') in allowed_game_ids([existing.get('game_id')], 'daily'):
                raise ValueError('Daily baseline game changed: '+day)
        out[day]={'game_id':gid,'starting_champion_score':best_score(gid,eligible),'scoring_rule':signature(gid),
                  'observed_at':now.isoformat(),
                  'evidence':'pre_start_approved_iscored_score_snapshot'}
    return out

def interval(kind,day):
    begin=datetime.strptime(day,'%Y-%m-%d').replace(tzinfo=NY)
    if kind=='daily' or kind=='thursday':
        end=datetime.combine((begin+timedelta(days=1)).date(),
                             datetime.min.time(),tzinfo=NY)
    else:
        y,m=begin.year,begin.month
        end=datetime(y+(m==12),m%12+1,1,tzinfo=NY)
    return begin,end,end+timedelta(hours=GRACE_HOURS[kind])

def candidates(rows,events,now):
    by_event={}
    invalid=0
    for row in rows:
        if not isinstance(row,dict):continue
        gid=str(row.get('game') or '')
        sid=str(row.get('id') or '').strip()
        player=str(row.get('name') or '').strip().upper()[:48]
        if not gid or not sid or not player:continue
        raw=row.get('score')
        if isinstance(raw,bool):continue
        try:score=int(raw)
        except (ValueError,TypeError):continue
        if score<0:continue
        when=approval_time(row.get('date'))
        if not when:invalid+=1;continue
        # Prevent untrusted approval times in future from producing awards.
        if when>now.astimezone(NY)+timedelta(minutes=5):continue
        for (kind,day),event in events.items():
            if gid!=event['game_id']:continue
            start,end,cutoff=interval(kind,day)
            if start<=when<cutoff:
                key=(kind,day,player)
                item={'kind':kind,'date':day,'player':player,'game_id':gid,
                      'game':event['game'],'score':score,'score_id':sid,
                      'approved_at_policy_et':when.isoformat()}
                previous=by_event.get(key)
                if previous is None or (numeric(gid) and (-rank_key(gid,score),-when.timestamp(),sid)>(-rank_key(gid,previous['score']),-datetime.fromisoformat(previous['approved_at_policy_et']).timestamp(),previous['score_id'])):
                    by_event[key]=item
    return by_event,invalid

def process(rows,daily_archive,daily_live,thursday_state,monthly_public,ledger,now,enabled=False,baselines=None,monthly_archive=None):
    if ledger.get('schema_version')!=1 or not isinstance(ledger.get('verified_plays'),list) or not isinstance(ledger.get('awards'),list):
        raise ValueError('Invalid official verified ledger')
    events=scheduled(daily_archive,daily_live,thursday_state,monthly_public,baselines,monthly_archive)
    # Monthly participation and trophies belong exclusively to the monthly
    # finalization engine. The legacy 24-hour approval proxy must not write
    # competing monthly awards or attendance records.
    events={key:value for key,value in events.items() if key[0]!='monthly'}
    matched,invalid=candidates(rows,events,now)
    proposed=[]
    for (kind,day,player),c in sorted(matched.items()):
        if any(p.get('kind')==kind and p.get('date')==day and
               str(p.get('player') or '').upper()==player
               for p in ledger['verified_plays'] if isinstance(p,dict)):continue
        # An existing confirmed champion already implies attendance.
        if any(a.get('type')=={'daily':'daily_champion','thursday':'thursday_champion','monthly':'gotm_champion'}[kind]
               and str(a.get('player') or '').upper()==player and
               (str(a.get('event_month') or '')==day[:7] if kind=='monthly' else a.get('date')==day)
               for a in ledger['awards'] if isinstance(a,dict)):continue
        proposed.append(c)
    report={'schema_version':1,'mode':'enabled' if enabled else 'preview',
      'policy':'approved_score_within_event_start_to_end_plus_24h',
      'approval_timezone_assumption':'America/Chicago for naive iScored API timestamps; verify with source',
      'caveat':'Approval timestamp is NOT original submission time. Grace policy can include scores not originally played during event.',
      'matches':len(matched),'new_participation_credits':len(proposed),
      'unparseable_dates':invalid,'proposed_credits':proposed,
      'new_championships':[],'no_push_notifications':True}
    if not enabled:return ledger,report,False
    updated=json.loads(json.dumps(ledger))
    for c in proposed:
        kind=c['kind'];day=c['date'];player=c['player']
        p={k:c[k] for k in ('kind','date','player','game_id','game','score','score_id')}
        p.update({'event_key':f"{kind}:{day}:{c['game_id']}:{player}",
            'verified_at':now.isoformat(),'trophy_issued':False,
            'approval_time_policy':c['approved_at_policy_et'],
            'verification_method':'approved_iscored_score_with_24h_generous_grace'})
        if kind=='monthly':p['event_month']=day[:7]
        updated['verified_plays'].append(p)
    # Finalize winners only AFTER the full generous approval window closes.
    # A Daily trophy is Gold-level within the challenge achievement system;
    # it DOES NOT grant a separate iScored first-place Gold medal.
    # Never infer a starting threshold from scores approved after kickoff.
    newly_awarded=[]
    for (kind,day),ev in sorted(events.items()):
        _,_,cutoff=interval(kind,day)
        if now.astimezone(NY)<cutoff:continue
        attendees=[c for (k,d,_),c in matched.items() if k==kind and d==day]
        if not attendees:continue
        champion_type={'daily':'daily_champion','thursday':'thursday_champion',
                       'monthly':'gotm_champion'}[kind]
        # Thursday and GOTM have one final podium result per competition
        # (with ties). Daily is different: EVERY player who beats the locked
        # starting champion gets one Gold-level Daily Champion trophy.
        # Never stop scanning other players just because a Daily winner exists.
        existing_champions=[
            a for a in updated['awards'] if isinstance(a,dict)
            and a.get('type')==champion_type and
            ((str(a.get('event_month') or '')==day[:7]) if kind=='monthly'
             else a.get('date')==day)
        ]
        if kind!='daily' and existing_champions:continue
        if not numeric(ev['game_id']) or (ascending(ev['game_id']) and day<'2026-12-22'):continue
        if kind=='daily':
            baseline=ev.get('starting_champion_score')
            if type(baseline) is not int or baseline<0 or not valid_baseline(ev['game_id'],(baselines or {}).get(day,{})):continue
            leaders=[c for c in attendees if better(ev['game_id'],c['score'],baseline)]
        else:
            # A weekly/monthly Champion is the highest qualifying score.
            max_score=best_score(ev['game_id'],(c['score'] for c in attendees))
            leaders=[c for c in attendees if c['score']==max_score]
        for c in leaders:
            # The permanent ledger is the authority: a later sync must never
            # issue a second Gold trophy to the same player for the same date.
            if any(str(a.get('player') or '').upper()==c['player']
                   for a in existing_champions):
                continue
            aid=f"{champion_type}:{day}:{c['player']}"
            if any(a.get('id')==aid for a in updated['awards']):continue
            award={'id':aid,'event_key':f"{kind}:{day}:{ev['game_id']}:{c['player']}",
               'type':champion_type,'name':{'daily':'Daily Champion',
                    'thursday':'Thursday Champion','monthly':'Game of the Month Champion'}[kind],
               'date':day,'player':c['player'],'game':ev['game'],
               'game_id':ev['game_id'],'score':c['score'],'score_id':c['score_id'],
               'verified_at':now.isoformat(),'verification_method':'approved_iscored_score_with_24h_generous_grace'}
            if kind=='daily':
                award['starting_champion_score']=baseline
                if ev.get('starting_champion_observed_at'):
                    award['starting_champion_observed_at']=ev['starting_champion_observed_at']
                if ev.get('starting_champion_evidence'):
                    award['starting_champion_evidence']=ev['starting_champion_evidence']
                award['gold_level']=True
                award['win_rule']='strictly_lower_than_locked_starting_champion_score' if ascending(ev['game_id']) else 'strictly_greater_than_locked_starting_champion_score'
            if kind=='monthly':award['event_month']=day[:7]
            updated['awards'].append(award)
            newly_awarded.append({'player':c['player'],'kind':kind,'date':day,'score':c['score']})
    # Monthly results have their own permanent trophies. Only publicly
    # revealed games may enter here, and nothing is awarded until the complete
    # month + 24-hour approval grace period has elapsed.
    monthly_trophies=[]
    for (kind,day),ev in sorted(events.items()):
        if kind!='monthly':continue
        _,_,cutoff=interval(kind,day)
        if now.astimezone(NY)<cutoff:continue
        attendees=[c for (k,d,_),c in matched.items() if k=='monthly' and d==day]
        if not attendees:continue
        benchmark=ev.get('benchmark')
        starting_record=ev.get('starting_record')
        # Require the genuine locked 75% target published at reveal;
        # never recompute it from month-end scores.
        valid_benchmark=(type(starting_record) is int and starting_record>=0
                         and type(benchmark) is int and
                         benchmark==(starting_record*3+3)//4)
        ordered=sorted(attendees,key=lambda c:(-c['score'],c['player']))
        seen_score=None
        rank=0
        for position,c in enumerate(ordered,1):
            if c['score']!=seen_score:
                rank=position
                seen_score=c['score']
            if rank in (1,2,3):
                medal={1:'Gold',2:'Silver',3:'Bronze'}[rank]
                award_type=f'gotm_podium_{rank}'
                aid=f'{award_type}:{day}:{c["player"]}'
                if not any(a.get('id')==aid for a in updated['awards']):
                    award={'id':aid,'event_key':f'monthly:{day}:{ev["game_id"]}:{c["player"]}',
                      'type':award_type,'name':f'Monthly {medal}',
                      'date':day,'event_month':day[:7],'player':c['player'],
                      'game_id':ev['game_id'],'game':ev['game'],
                      'score':c['score'],'score_id':c['score_id'],
                      'rank':rank,'verified_at':now.isoformat(),
                      'verification_method':'approved_iscored_score_with_24h_generous_grace'}
                    updated['awards'].append(award)
                    monthly_trophies.append({'player':c['player'],'type':award_type,'month':day[:7]})
            if valid_benchmark and c['score']>benchmark:
                award_type='gotm_beat_average'
                aid=f'{award_type}:{day}:{c["player"]}'
                if not any(a.get('id')==aid for a in updated['awards']):
                    updated['awards'].append({
                      'id':aid,'event_key':f'monthly:{day}:{ev["game_id"]}:{c["player"]}',
                      'type':award_type,'name':'Beat the Average',
                      'date':day,'event_month':day[:7],'player':c['player'],
                      'game_id':ev['game_id'],'game':ev['game'],
                      'score':c['score'],'score_id':c['score_id'],
                      'starting_record':starting_record,'locked_benchmark':benchmark,
                      'comparison':'strictly_greater_than_locked_75_percent_benchmark',
                      'verified_at':now.isoformat(),
                      'verification_method':'approved_iscored_score_with_24h_generous_grace'})
                    monthly_trophies.append({'player':c['player'],'type':award_type,'month':day[:7]})
    report['new_monthly_trophies']=monthly_trophies
    report['new_championships']=newly_awarded
    for p in {c['player'] for c in proposed if c['kind']=='daily'}:
        issue_daily_milestones(updated,p,now)
    issue_other_milestones(updated,now)
    updated['awards'].sort(key=lambda a:(a.get('date',''),a.get('id','')))
    updated['verified_plays'].sort(key=lambda p:(p.get('date',''),p.get('event_key','')))
    changed=(updated!=ledger)
    return updated,report,changed

def main():
    from thursday_challenge import fetch
    enabled=os.environ.get('GENEROUS_CREDIT_ENABLED','false').strip().lower()=='true'
    ledger=load('verified-challenge-awards.json',{'schema_version':1,'awards':[],'verified_plays':[]})
    rows=fetch()
    archive=load('daily-champion-history.json',{'days':[]})
    live=load('daily-champion.json',{'days':[]})
    now=datetime.now(timezone.utc)
    previous_baselines=load('daily-champion-baselines.json',{})
    baselines=capture_daily_baselines(rows,archive,live,previous_baselines,now)
    if baselines!=previous_baselines:
        BASELINES.write_text(json.dumps(baselines,indent=2)+'\n',encoding='utf-8')
    monthly_public=load('monthly-challenge-live.json',{})
    previous_months=load('published-monthly-challenge-history.json',
                         {'schema_version':1,'months':{}})
    published_months=capture_monthly_reveals(monthly_public,previous_months)
    if published_months!=previous_months:
        MONTHLY_ARCHIVE.write_text(json.dumps(published_months,indent=2)+'\n',encoding='utf-8')
    result,report,changed=process(rows,
      archive,
      live,
      load('thursday-challenge-state.json',{'weeks':{}}),
      monthly_public,
      ledger,now,enabled=enabled,baselines=baselines,
      monthly_archive=published_months)
    AUDIT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    if changed:
        OUT.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print('Approval-window mode:',report['mode'])
    print('New participation:',report['new_participation_credits'])
    print('Championships finalized:',len(report['new_championships']))
    print('No OneSignal pushes or score-medal changes.')

if __name__=='__main__':main()
