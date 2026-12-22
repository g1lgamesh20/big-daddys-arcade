"""Prospective scorer integration: ranking, time formatting, no historic award replay."""
import copy
import unittest
import json
import tempfile
from pathlib import Path
from unittest.mock import patch
import score_rules
from datetime import datetime, timezone, timedelta
from score_rules import better, rank_key, display, require_known, signature
from update_legends import build, build_podium
from gold_holder_history import evaluate as gold_history
from golden_encore import evaluate as gold_encore
from postfix_champion_awards import finalize
from generous_approval_credits import capture_daily_baselines
from personal_best_preview import preview
from send_medal_notifications import make_payload

NOW = datetime.fromisoformat('2026-12-24T10:00:00-05:00')
TIME = '50333'
LOW = '73335'
HIGH = '101598'
PONG = '112573'

def row(sid, player, game, score, day='2026-12-22'):
    return dict(id=str(sid), name=player, game=game, gameName=game, score=score,
                date=day+'T12:00:00-05:00')
def ledger():
    return {'schema_version':1,'awards':[], 'verified_plays':[]}

class ScoreRules(unittest.TestCase):
    def test_all_numeric_rules_and_winloss_guard(self):
        self.assertTrue(better(TIME,6010,6012))
        self.assertTrue(better(LOW,78,79))
        self.assertTrue(better(HIGH,100,90))
        self.assertFalse(better(TIME,6010,6010))
        self.assertEqual(display('50255',168460),'2:48.460')
        self.assertEqual(display('84683',37710),'0:37.710')
        self.assertEqual([display(TIME,n) for n in (6010,6011,6012)],['0:06.01']*3)
        with self.assertRaises(ValueError): rank_key(PONG,10)
        with self.assertRaises(ValueError): require_known([row(1,'A','missing',1)])
    def test_retained_rule_preserves_historical_time_order(self):
        with tempfile.TemporaryDirectory() as folder:
            active=Path(folder)/'active.json'
            status=Path(folder)/'status.json'
            active.write_text(json.dumps({'schema_version':1,'games':{'1':{'score_type':'points','sort_ascending':False}}}))
            status.write_text(json.dumps({'retained_scoring_rules':{'2':{'score_type':'time','sort_ascending':True},'1':{'score_type':'time','sort_ascending':True}}}))
            try:
                with patch.object(score_rules,'CATALOG',active),patch.object(score_rules,'STATUS',status):
                    score_rules.catalog.cache_clear()
                    require_known([row(1,'A','2',6010)])
                    self.assertTrue(better('2',6010,6012))
                    self.assertTrue(better('1',100,90))
            finally:
                score_rules.catalog.cache_clear()
    def test_rank_medals_papa_ties_and_personal_best(self):
        rows=[row(1,'A',TIME,6012),row(2,'A',TIME,6010),row(3,'B',TIME,6010),
              row(4,'C',TIME,6011),row(5,'A',LOW,79),row(6,'C',LOW,78),
              row(7,'A',HIGH,10),row(8,'B',HIGH,20),row(9,'C',PONG,999)]
        data=build({'scores':rows})
        champs={(r['game_id'],r['player'],r['score']) for r in data['champions']}
        self.assertEqual(champs,{(TIME,'A',6010),(TIME,'B',6010),(LOW,'C',78),(HIGH,'B',20)})
        podium=build_podium(rows)
        ranks={(r['game_id'],r['player']):r['rank'] for r in podium}
        self.assertEqual(ranks[(TIME,'C')],3)
        self.assertEqual(ranks[(LOW,'C')],1)
        self.assertEqual(ranks[(HIGH,'B')],1)
        self.assertEqual(next(r for r in data['standings'] if r['player']=='A')['points'],280)
        self.assertNotIn(PONG,{r['game_id'] for r in podium})
        self.assertIn('0:06.01',make_payload(next(r for r in podium if r['id']=='2'))['contents']['en'])
    def test_dragster_operator_tie_break(self):
        rows=[row(1,'SPC',TIME,6012),row(2,'MAB',TIME,6011),row(3,'FO',TIME,6010)]
        self.assertEqual([(p['player'],p['rank'],p['display_score']) for p in build_podium(rows)],
                         [('FO',1,'0:06.01'),('MAB',2,'0:06.01'),('SPC',3,'0:06.01')])
    def test_quiet_gold_rebase_then_real_improvement(self):
        original=[row(1,'A',TIME,6012),row(2,'B',TIME,6011)]
        state,_=gold_history(original,None,set(),NOW)
        # Simulate legacy higher-is-better baseline.
        baseline=state['holders_by_game'][TIME]
        baseline.update(score=6012,holders=['A'],winning_scores=[{'score_id':'1','player':'A'}])
        baseline.pop('scoring_rule')
        history_before=copy.deepcopy(state)
        actual,events=gold_history(original,state,{'1','2'},NOW+timedelta(minutes=1))
        self.assertEqual(events,[])
        self.assertEqual(state,history_before)
        self.assertEqual(actual['holders_by_game'][TIME]['holders'],['B'])
        next_state,events=gold_history(original+[row(3,'A',TIME,6010)],actual,{'1','2'},NOW+timedelta(minutes=2))
        self.assertEqual(events[0]['new_score'],6010)
        self.assertEqual(events[0]['scoring_rule'],signature(TIME))
        old_encore={'schema_version':1,'gold_by_game':{TIME:baseline},'improvements':[]}
        previous=ledger();previous['awards']=[{'id':'historical','player':'A'}]
        state2,unchanged,earned=gold_encore(original,old_encore,{'1','2'},previous,NOW)
        self.assertEqual(earned,[]);self.assertEqual(unchanged,previous)
        _,updated,earned=gold_encore(original+[row(4,'B',TIME,6009)],state2,{'1','2'},previous,NOW)
        self.assertEqual(len(earned),1)
        self.assertIn(previous['awards'][0],updated['awards'])
    def test_daily_locked_target_and_no_old_baseline_award(self):
        day='2026-12-22'; schedule={'days':[{'date':day,'game_id':TIME,'game':'Dragster'}]}
        before=datetime.fromisoformat('2026-12-21T23:00:00-05:00')
        lock=capture_daily_baselines([row(1,'A',TIME,6012,'2026-12-21'),row(2,'B',TIME,6011,'2026-12-21')],schedule,{'days':[]},{},before)
        self.assertEqual(lock[day]['starting_champion_score'],6011)
        attempts=[row(3,'A',TIME,6010),row(4,'B',TIME,6011),row(5,'C',TIME,6012)]
        result,_,_=finalize(attempts,schedule,{'days':[]},{'weeks':{}},lock,ledger(),NOW,enabled=True)
        self.assertEqual([a['player'] for a in result['awards']],['A'])
        old=copy.deepcopy(lock);old[day].pop('scoring_rule')
        result,_,_=finalize(attempts,schedule,{'days':[]},{'weeks':{}},old,ledger(),NOW,enabled=True)
        self.assertEqual(result['awards'],[])
    def test_personal_best_strict_and_prospective(self):
        entries=[row(1,'A',TIME,6012,'2026-12-20'),row(2,'A',TIME,6011,'2026-12-21'),
                 row(3,'A',TIME,6010),row(4,'A',TIME,6013,'2026-12-23')]
        scores={r['id']:{'score_id':r['id'],'name':r['name'],'game':r['game'],'gameName':'Dragster','score':r['score'],'date':r['date'],'first_observed_at':NOW.isoformat()} for r in entries}
        report=preview({'schema_version':1,'policy':'post_2026_11_19_approved_iscored_scores','scores':scores})
        self.assertEqual(report['improvement_events'],1)
        self.assertEqual(report['examples'][0]['new_best'],6010)

if __name__=='__main__':unittest.main()
