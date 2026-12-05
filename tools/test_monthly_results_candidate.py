#!/usr/bin/env python3
"""Offline selected-game candidate checks; no external services."""
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo
from monthly_results_candidate import candidate

NY = ZoneInfo('America/New_York')
def at(s): return datetime.fromisoformat(s).replace(tzinfo=NY)

class CandidateTests(unittest.TestCase):
    def test_unrelated_pending_games_do_not_affect_podium(self):
        rows = [
            {'game':'70346','name':'DON','score':500,'date':'2026-12-31T23:55:00-05:00'},
            {'game':'70346','name':'RDG','score':500,'date':'2026-12-31T23:54:00-05:00'},
            {'game':'70346','name':'DAY','score':200,'date':'2026-12-30T10:00:00-05:00'},
            {'game':'999','name':'OTHER','score':999999,'date':'2026-12-31T23:59:00-05:00'},
            {'game':'70346','name':'LATE','score':999,'date':'2027-01-01T00:00:00-05:00'},
        ]
        result = candidate('2026-12','70346',rows,at('2027-01-02T09:00:00'))
        self.assertEqual([(p['player'],p['rank']) for p in result['podium']],
                         [('DON',1),('RDG',1),('DAY',3)])
        self.assertEqual(result['status'],'candidate_not_verified')
        self.assertEqual(result['approval_queue_complete'],'unknown')
        self.assertFalse(result['original_submission_timestamps_verified'])
    def test_central_time_is_converted_before_eastern_cutoff(self):
        rows = [
            {'game':'70346','name':'ON_TIME','score':400,'date':'12/31/2026 10:59:00 PM'},
            {'game':'70346','name':'TOO_LATE','score':900,'date':'12/31/2026 11:01:00 PM'},
        ]
        result = candidate('2026-12','70346',rows,at('2027-01-02T09:00:00'))
        self.assertEqual([p['player'] for p in result['podium']], ['ON_TIME'])
    def test_other_game_invalid_timestamp_does_not_block(self):
        rows = [
            {'game':'999','name':'OTHER','score':999,'date':'bad'},
            {'game':'70346','name':'DON','score':50,'date':'2026-12-30T10:00:00-05:00'},
        ]
        result = candidate('2026-12','70346',rows,at('2027-01-02T09:00:00'))
        self.assertEqual(result['unparseable_selected_game_dates'],0)
        self.assertEqual(result['podium'][0]['player'],'DON')
    def test_9am_gate(self):
        with self.assertRaises(ValueError):
            candidate('2026-12','70346',[],at('2027-01-02T08:59:59'))
    def test_missing_dates_are_reported(self):
        result=candidate('2026-12','70346',
            [{'game':'70346','date':'bad','name':'DON','score':500}],
            at('2027-01-02T09:01:00'))
        self.assertEqual(result['unparseable_selected_game_dates'],1)
        self.assertEqual(result['podium'],[])


class SnapshotTests(unittest.TestCase):
 def test_snapshot_hash_is_order_independent_and_game_scoped(self):
  now=datetime.fromisoformat('2027-01-02T09:05:00-05:00')
  rows=[{'game':'99','name':'DON','score':900,'date':'2026-12-20 10:00:00','id':'a'},
        {'game':'99','name':'RDG','score':800,'date':'2026-12-21 10:00:00','id':'b'}]
  a=candidate('2026-12','99',rows,now)
  b=candidate('2026-12','99',list(reversed(rows))+[{'game':'other','id':'z'}],now)
  self.assertEqual(a['snapshot_sha256'],b['snapshot_sha256'])
  self.assertEqual(a['snapshot_selected_game_row_count'],2)
  self.assertEqual(a['snapshot_visible_rows'],b['snapshot_visible_rows'])
  self.assertEqual({r['id'] for r in a['snapshot_visible_rows']},{'a','b'})
  self.assertFalse(a['snapshot_cutoff_guaranteed'])
  self.assertEqual(a['snapshot_delay_seconds'],300)
  self.assertFalse(a['snapshot_exact_cutoff'])
  self.assertEqual(a['status'],'candidate_not_verified')
 def test_snapshot_hash_changes_with_visible_score(self):
  now=datetime.fromisoformat('2027-01-02T09:05:00-05:00')
  row={'game':'99','name':'DON','score':900,'date':'2026-12-20 10:00:00','id':'a'}
  a=candidate('2026-12','99',[row],now)
  b=candidate('2026-12','99',[{**row,'score':901}],now)
  self.assertNotEqual(a['snapshot_sha256'],b['snapshot_sha256'])

if __name__=='__main__': unittest.main()
