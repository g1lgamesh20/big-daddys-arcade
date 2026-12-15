"""Numeric scoring rollout: real game IDs, synthetic scores; no network/awards."""
import unittest
from datetime import datetime, timezone, timedelta
from score_rules import quality, display, signature, numeric
from update_legends import build
from golden_encore import evaluate as encore
from gold_holder_history import evaluate as gold
from send_medal_notifications import make_payload
from generous_approval_credits import process, capture_daily_baselines

NOW = datetime(2026,12,16,15,tzinfo=timezone.utc)
def row(sid,p,g,s,date='2026-12-15T12:00:00-05:00'):
    return {'id':sid,'name':p,'game':g,'gameName':{'50333':'Dragster','84683':'Barnstorming','50255':'Virtua Racing','73335':'Golden Tee Fore!','112573':'Pong'}.get(g,'Ordinary'), 'score':s,'date':date}
def ledger():return {'schema_version':1,'awards':[],'verified_plays':[]}

class Rules(unittest.TestCase):
    def test_actual_examples(self):
        rows=[row(1,'SPC','50333',6012),row(2,'MAB','50333',6011),row(3,'FO','50333',6010),
              row(4,'VJG','84683',57890),row(5,'DON','84683',40440),row(6,'VJG','84683',37710),
              row(7,'VJG','50255',168460),row(8,'DON','73335',80),row(9,'FO','73335',79),
              row(10,'DON','50041',900),row(11,'FO','50041',800),row(12,'DON','112573',999)]
        d=build({'scores':rows})
        self.assertEqual({c['game_id']:c['player'] for c in d['champions']},
            {'50333':'FO','84683':'VJG','50255':'VJG','73335':'FO','50041':'DON'})
        self.assertEqual(next(c for c in d['champions'] if c['game_id']=='50255')['display_score'],'2:48.460')
        self.assertEqual(next(c for c in d['champions'] if c['game_id']=='84683')['score'],37710)
        self.assertEqual(next(c for c in d['standings'] if c['player']=='FO')['gold'],2)
        self.assertFalse(numeric('112573'))
    def test_quiet_rebaseline_and_prospective_improvement(self):
        old=[row(1,'DON','50333',6020),row(2,'FO','50333',6010)]
        # Old (incorrect descending) record must rebaseline quietly.
        state={'schema_version':1,'gold_by_game':{'50333':{'score':6020,'holders':['DON'],'winning_scores':[{'score_id':'1'}],'game':'Dragster'}},'improvements':[]}
        next_state, out, events=encore(old,state,{1,2},ledger(),NOW)
        self.assertEqual(events,[])
        self.assertEqual(next_state['gold_by_game']['50333']['score'],6010)
        self.assertEqual(out,ledger())
        _,out,events=encore(old+[row(3,'FO','50333',6000)],next_state,{1,2},out,NOW+timedelta(hours=1))
        self.assertEqual(len(events),1)
        self.assertEqual(events[0]['improved_gold_score'],6000)
        h={'schema_version':1,'policy':'observed_approved_snapshots_only','holders_by_game':{'50333':{'score':6020,'holders':['DON'],'winning_scores':[{'score_id':'1'}],'game':'Dragster'}},'transitions':[]}
        h,ev=gold(old,h,{1,2},NOW);self.assertEqual(ev,[])
        h,ev=gold(old+[row(4,'DON','50333',5990)],h,{1,2},NOW+timedelta(hours=1))
        self.assertEqual(ev[0]['type'],'takeover')
        self.assertEqual(ev[0]['scoring_rule'],'time:ascending')
    def test_medal_notification(self):
        a={'id':'7','game':'Virtua Racing','game_id':'50255','player':'VJG','rank':1,'medal':'gold','score':168460}
        self.assertIn('2:48.460!',make_payload(a)['contents']['en'])
        self.assertNotIn('points',make_payload(a)['contents']['en'])
    def test_tied_fastest(self):
        d=build({'scores':[row(1,'A','50333',6010),row(2,'B','50333',6010),row(3,'C','50333',6011)]})
        self.assertEqual(len(d['champions']),2)
        self.assertEqual(next(x for x in d['standings'] if x['player']=='C')['bronze'],1)
    def test_daily_future_baseline_and_awards(self):
        future={'days':[{'date':'2026-12-16','game_id':'50333','game':'Dragster'}]}
        start=datetime(2026,12,15,18,tzinfo=timezone.utc)
        bases=capture_daily_baselines([row(1,'DON','50333',6020),row(2,'FO','50333',6010)],{'days':[]},future,{},start)
        self.assertEqual(bases['2026-12-16']['starting_champion_score'],6010)
        played=[row(3,'DON','50333',6000,'2026-12-16T12:00:00-05:00'),row(4,'FO','50333',6030,'2026-12-16T13:00:00-05:00')]
        out, report, changed=process(played,{'days':[]},future,{'weeks':{}},{},ledger(),datetime(2026,12,19,15,tzinfo=timezone.utc),True,bases)
        winners=[a['player'] for a in out['awards'] if a['type']=='daily_champion']
        self.assertEqual(winners,['DON'])
        stale={'2026-12-16':{'game_id':'50333','starting_champion_score':6020}}
        out,_,_=process(played,{'days':[]},future,{'weeks':{}},{},ledger(),datetime(2026,12,19,15,tzinfo=timezone.utc),True,stale)
        self.assertFalse([a for a in out['awards'] if a['type']=='daily_champion'])
if __name__=='__main__':unittest.main()
