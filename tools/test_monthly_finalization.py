#!/usr/bin/env python3
"""Offline monthly 9 AM finalized podium, participation, benchmark tests."""
import unittest
from datetime import datetime
from monthly_finalization import finalize
from monthly_results_candidate import candidate
from send_monthly_notification import safe_result
def at(s):return datetime.fromisoformat(s)
def ledger():return {'schema_version':1,'verified_plays':[],'awards':[]}
def final():return {'schema_version':1,'months':{}}
def archive():return {'schema_version':1,'months':{'2026-12':{
 'game_id':'99','game':'Robotron','starting_record':1000,'benchmark':750}}}
def row(player,score,date,id='s'):
 return {'name':player,'game':'99','score':score,'date':date,'id':id}
def run(rows,now='2027-01-02T09:00:00-05:00',published=None,awards=None,existing=None,enabled=True,snapshot=None):
 return finalize(rows,published if published is not None else archive(),
   awards if awards is not None else ledger(),
   existing if existing is not None else final(),at(now),enabled,snapshot=snapshot)
class Tests(unittest.TestCase):
 def test_9am_preview_has_no_award_writes(self):
  l,f,r,changed=run([row('DON',900,'2026-12-31 22:59:59','a')],
      now='2027-01-02T09:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(l,ledger())
  self.assertEqual(f,final())
  self.assertEqual(r['status'],'preview_finalizable')
  self.assertEqual(r['entrant_count'],1)
 def test_before_9am_cannot_finalize(self):
  l,f,r,changed=run([row('DON',900,'2026-12-31 22:59:59','a')],
      now='2027-01-02T08:59:59-05:00',enabled=True)
  self.assertFalse(changed)
  self.assertEqual(r['status'],'not_ready')
 def test_enabled_write_requires_snapshot(self):
  with self.assertRaisesRegex(ValueError,'immutable monthly snapshot'):
   run([row('DON',900,'2026-12-31 22:59:59','a')],
       now='2027-01-02T09:00:00-05:00',enabled=True)
 def test_no_entrants_still_not_finalized(self):
  l,f,r,changed=run([],now='2027-01-02T09:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(f,final())
 def test_unparseable_dates_hold(self):
  l,f,r,changed=run([row('DON',900,'garbage')],
      now='2027-01-02T09:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(r['status'],'unparseable_dates_hold')
 def test_no_premature_game(self):
  l,f,r,changed=run([row('DON',900,'2026-12-20 10:00:00')],
      published={'schema_version':1,'months':{}},
      now='2027-01-02T09:00:00-05:00',enabled=False)
  self.assertEqual(r['status'],'missing_revealed_month')
  self.assertFalse(changed)
 def test_finalized_snapshot_ties_mean_cutoff_and_idempotency(self):
  rows=[row('DON',1000,'2026-12-31 22:59:59','a'),
        row('RDG',1000,'2026-12-30 12:00:00','b'),
        row('DAY',700,'2026-12-20 12:00:00','c'),
        row('DON',800,'2026-12-20 12:00:00','d'),
        row('FO',9999,'2026-12-31 23:00:00','e')]
  snapshot=candidate('2026-12','99',rows,at('2027-01-02T09:01:00-05:00'))
  l,f,r,changed=run([],now='2027-01-02T09:12:00-05:00',snapshot=snapshot)
  self.assertTrue(changed)
  self.assertEqual(r['entrant_count'],3)
  self.assertEqual([(x['player'],x['rank']) for x in f['months']['2026-12']['podium']],[('RDG',1),('DON',1),('DAY',3)])
  self.assertEqual(len(l['verified_plays']),3)
  self.assertEqual({x['player'] for x in l['awards'] if x['type']=='gotm_beat_player_average'},{'DON','RDG'})
  self.assertEqual({x['player'] for x in l['awards'] if x['type']=='gotm_beat_average'},{'DON','RDG'})
  self.assertIsNone(f['months']['2026-12']['all_pending_resolved'])
  self.assertIsNotNone(safe_result(f,'2026-12',at('2027-01-02T09:12:00-05:00'),archive()))
  self.assertFalse(run([],now='2027-01-02T09:42:00-05:00',awards=l,existing=f,snapshot=snapshot)[3])
  snapshot['snapshot_visible_rows'][0]['score']=99999
  with self.assertRaisesRegex(ValueError,'integrity mismatch'):
   run([],now='2027-01-02T09:12:00-05:00',snapshot=snapshot)
if __name__=='__main__':unittest.main()
