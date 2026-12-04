#!/usr/bin/env python3
import unittest
from datetime import datetime, timezone
from secret_evidence_journal import empty, merge, preview

NOW=datetime(2026,11,24,12,tzinfo=timezone.utc)
def score(i,game='A',date='2026-11-23T02:00:00-05:00'):
    return {'id':str(i),'name':'DON','game':game,'gameName':'Robotron','score':100,'date':date}

class JournalTests(unittest.TestCase):
    def test_add_and_idempotent(self):
        state,n=merge(empty(),[score(1)],NOW)
        self.assertEqual(n,1)
        state2,n=merge(state,[score(1)],NOW)
        self.assertEqual(n,0)
        self.assertEqual(state,state2)
    def test_retains_disappeared_scores(self):
        state,_=merge(empty(),[score(1)],NOW)
        next_state,n=merge(state,[],NOW)
        self.assertEqual(n,0)
        self.assertEqual(len(next_state['scores']),1)
    def test_conflicting_player_rejected(self):
        state,_=merge(empty(),[score(1)],NOW)
        changed=score(1);changed['name']='OTHER'
        with self.assertRaises(ValueError):merge(state,[changed],NOW)
    def test_conflicting_timestamp_rejected(self):
        state,_=merge(empty(),[score(1)],NOW)
        with self.assertRaises(ValueError):merge(state,[score(1,date='2026-11-23T03:00:00-05:00')],NOW)
    def test_conflicting_score_rejected(self):
        state,_=merge(empty(),[score(1)],NOW)
        changed=score(1);changed['score']=101
        with self.assertRaises(ValueError):merge(state,[changed],NOW)
    def test_operator_corrected_score_preserves_audit(self):
        old=score('393046');old.update(name='KAK',game='50240',gameName='NIBBLER',score=12500)
        state,_=merge(empty(),[old],NOW)
        corrected=dict(old,score=1250)
        state,n=merge(state,[corrected],NOW)
        self.assertEqual(n,0)
        self.assertEqual(state['scores']['393046']['score'],1250)
        self.assertEqual(state['corrections']['393046']['original']['score'],12500)
        self.assertEqual(state['corrections']['393046']['corrected']['score'],1250)
        state2,n=merge(state,[corrected],NOW)
        self.assertEqual(n,0)
        self.assertEqual(state,state2)
    def test_operator_corrected_game_preserves_audit(self):
        old=score('393188',game='50241');old.update(name='POD',gameName='RALLY X',score=10650)
        state,_=merge(empty(),[old],NOW)
        corrected=dict(old,game='50242',gameName='New Rally-X')
        state,n=merge(state,[corrected],NOW)
        self.assertEqual(state['scores']['393188']['game'],'50242')
        self.assertEqual(state['corrections']['393188']['original']['game'],'50241')
        self.assertEqual(n,0)
    def test_operator_correction_rejects_extra_field_change(self):
        old=score('393046');old.update(name='KAK',game='50240',score=12500)
        state,_=merge(empty(),[old],NOW)
        with self.assertRaises(ValueError):
            merge(state,[dict(old,score=1250,name='OTHER')],NOW)
    def test_operator_correction_rejects_wrong_new_value(self):
        old=score('393046');old.update(name='KAK',game='50240',score=12500)
        state,_=merge(empty(),[old],NOW)
        with self.assertRaises(ValueError):
            merge(state,[dict(old,score=1200)],NOW)
    def test_operator_correction_rejects_rollback(self):
        old=score('393046');old.update(name='KAK',game='50240',score=12500)
        state,_=merge(empty(),[old],NOW)
        state,_=merge(state,[dict(old,score=1250)],NOW)
        with self.assertRaises(ValueError):
            merge(state,[old],NOW)
    def test_correction_does_not_issue_awards(self):
        old=score('393046');old.update(name='KAK',game='50240',score=12500)
        state,_=merge(empty(),[old],NOW)
        state,_=merge(state,[dict(old,score=1250)],NOW)
        ledger={'schema_version':1,'awards':[],'verified_plays':[]}
        preview(state,ledger,NOW)
        self.assertEqual(ledger['awards'],[])

    def test_committed_journal_operator_corrections(self):
        # Exercise the exact historical entries, not just synthetic fixtures.
        import json
        from secret_evidence_journal import JOURNAL
        historical=json.loads(JOURNAL.read_text(encoding='utf-8'))
        original=json.loads(json.dumps(historical))
        rows=[]
        for sid,changed in (('393046',{'score':1250}),
                            ('393188',{'game':'50242','gameName':'New Rally-X'})):
            entry=historical['scores'][sid]
            rows.append({'id':sid,'name':entry['name'],'game':entry['game'],
                         'gameName':entry['gameName'],'score':entry['score'],
                         'date':entry['date']} | changed)
        updated,n=merge(historical,rows,datetime(2026,12,4,18,tzinfo=timezone.utc))
        self.assertEqual(n,0)
        self.assertEqual(updated['scores']['393046']['score'],1250)
        self.assertEqual(updated['scores']['393188']['game'],'50242')
        self.assertEqual(updated['corrections']['393046']['original']['score'],12500)
        self.assertEqual(updated['corrections']['393188']['original']['game'],'50241')
        self.assertEqual(historical,original)
        again,n=merge(updated,rows,datetime(2026,12,4,18,tzinfo=timezone.utc))
        self.assertEqual(n,0)
        self.assertEqual(updated,again)

    def test_no_pre_fix_entries(self):
        state,n=merge(empty(),[score(1,date='2026-11-18T01:00:00-05:00')],NOW)
        self.assertEqual(n,0)
        self.assertFalse(state['scores'])
    def test_night_owl_preview_does_not_modify_ledger(self):
        state,_=merge(empty(),[score(1)],NOW)
        ledger={'schema_version':1,'awards':[],'verified_plays':[]}
        report=preview(state,ledger,NOW)
        self.assertEqual(report['mode'],'preview_only')
        self.assertEqual(report['proposed'][0]['id'],'secret_night_owl:DON')
        self.assertEqual(ledger['awards'],[])
    def test_invalid_journal_fails_closed(self):
        with self.assertRaises(ValueError):merge({},[score(1)],NOW)

if __name__=='__main__':unittest.main()
