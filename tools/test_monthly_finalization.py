#!/usr/bin/env python3
"""Offline monthly 9 AM finalized podium, participation, benchmark tests."""
import unittest
from datetime import datetime
from monthly_finalization import finalize
from send_monthly_notification import safe_result
def at(s):return datetime.fromisoformat(s)
def ledger():return {'schema_version':1,'verified_plays':[],'awards':[]}
def final():return {'schema_version':1,'months':{}}
def archive():return {'schema_version':1,'months':{'2026-12':{
 'game_id':'99','game':'Robotron','starting_record':1000,'benchmark':750}}}
def row(player,score,date,id='s'):
 return {'name':player,'game':'99','score':score,'date':date,'id':id}
def run(rows,now='2027-01-01T12:00:00-05:00',published=None,awards=None,existing=None,enabled=True):
 return finalize(rows,published if published is not None else archive(),
   awards if awards is not None else ledger(),
   existing if existing is not None else final(),at(now),enabled)
class Tests(unittest.TestCase):
 def test_noon_preview_has_no_award_writes(self):
  l,f,r,changed=run([row('DON',900,'2026-12-31 22:59:59','a')],
      now='2027-01-01T12:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(l,ledger())
  self.assertEqual(f,final())
  self.assertEqual(r['status'],'preview_finalizable')
  self.assertEqual(r['entrant_count'],1)
 def test_before_noon_cannot_finalize(self):
  l,f,r,changed=run([row('DON',900,'2026-12-31 22:59:59','a')],
      now='2027-01-01T11:59:59-05:00',enabled=True)
  self.assertFalse(changed)
  self.assertEqual(r['status'],'not_ready')
 def test_enabled_write_is_blocked_even_after_noon(self):
  with self.assertRaisesRegex(ValueError,'independent original submission'):
   run([row('DON',900,'2026-12-31 22:59:59','a')],
       now='2027-01-01T12:00:00-05:00',enabled=True)
 def test_no_entrants_still_not_finalized(self):
  l,f,r,changed=run([],now='2027-01-01T12:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(f,final())
 def test_unparseable_dates_hold(self):
  l,f,r,changed=run([row('DON',900,'garbage')],
      now='2027-01-01T12:00:00-05:00',enabled=False)
  self.assertFalse(changed)
  self.assertEqual(r['status'],'unparseable_dates_hold')
 def test_no_premature_game(self):
  l,f,r,changed=run([row('DON',900,'2026-12-20 10:00:00')],
      published={'schema_version':1,'months':{}},
      now='2027-01-01T12:00:00-05:00',enabled=False)
  self.assertEqual(r['status'],'missing_revealed_month')
  self.assertFalse(changed)
if __name__=='__main__':unittest.main()
