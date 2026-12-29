#!/usr/bin/env python3
"""Backstop decision tests; no network, medal changes or real dispatch."""
import unittest
from datetime import datetime,timezone,timedelta
from refresh_backstop import should_dispatch,recovery_attempt_gate

NOW=datetime(2026,11,20,16,0,tzinfo=timezone.utc)
def health(minutes):
    return {'schema_version':1,'last_success_at':(NOW-timedelta(minutes=minutes)).isoformat()}

class RefreshBackstopTests(unittest.TestCase):
    def test_fresh_30min_stays_idle(self):
        self.assertEqual(should_dispatch(health(30),NOW),(False,'fresh'))
    def test_35min_boundary_stays_idle(self):
        self.assertEqual(should_dispatch(health(35),NOW),(False,'fresh'))
    def test_36min_stale_dispatches(self):
        self.assertEqual(should_dispatch(health(36),NOW),(True,'stale'))
    def test_four_hour_gap_dispatches(self):
        self.assertEqual(should_dispatch(health(289),NOW),(True,'stale'))
    def test_missing_heartbeat_dispatches(self):
        self.assertEqual(should_dispatch(None,NOW),(True,'missing_or_invalid_heartbeat'))
    def test_corrupt_stamp_dispatches(self):
        self.assertEqual(should_dispatch({'schema_version':1,'last_success_at':'bad'},NOW),
            (True,'missing_or_invalid_timestamp'))
    def test_future_stamp_is_not_blindly_trusted(self):
        self.assertEqual(should_dispatch(health(-20),NOW),(True,'untrusted_future_heartbeat'))
    def test_utc_z_supported(self):
        a=health(34);a['last_success_at']=a['last_success_at'].replace('+00:00','Z')
        self.assertEqual(should_dispatch(a,NOW),(False,'fresh'))
    def test_reject_naive_now(self):
        with self.assertRaisesRegex(ValueError,'timezone-aware'):
            should_dispatch(health(30),datetime(2026,11,20,16))
    def test_invalid_threshold(self):
        with self.assertRaisesRegex(ValueError,'positive'):
            should_dispatch(health(30),NOW,0)
class RecoveryAttemptGateTests(unittest.TestCase):
    def row(self, minutes, conclusion='failure', status='completed'):
        return {'status':status,'conclusion':conclusion,
                'updatedAt':(NOW-timedelta(minutes=minutes)).isoformat()}
    def test_recent_failure_defers_extra_retry(self):
        self.assertEqual(recovery_attempt_gate([self.row(15)],NOW),(False,'recent_primary_failure_cooldown'))
    def test_old_failure_allows_recovery(self):
        self.assertEqual(recovery_attempt_gate([self.row(90)],NOW),(True,'recovery_allowed'))
    def test_two_failures_extend_cooldown_without_disabling_regular_schedule(self):
        self.assertFalse(recovery_attempt_gate([self.row(100),self.row(120)],NOW)[0])
        self.assertTrue(recovery_attempt_gate([self.row(180),self.row(200)],NOW)[0])
    def test_newer_success_ends_previous_outage(self):
        self.assertTrue(recovery_attempt_gate([self.row(15),self.row(5,'success')],NOW)[0])
    def test_recent_success_does_not_block_stale_heartbeat_recovery(self):
        self.assertEqual(recovery_attempt_gate([self.row(5,'success')],NOW),(True,'recovery_allowed'))
    def test_pending_even_with_old_failure(self):
        self.assertEqual(recovery_attempt_gate([self.row(45),self.row(1,'','queued')],NOW),(False,'primary_run_pending'))
    def test_cancelled_and_timed_out_count_as_unsuccessful(self):
        for conclusion in ('cancelled','timed_out','startup_failure'):
            self.assertFalse(recovery_attempt_gate([self.row(3,conclusion)],NOW)[0])
    def test_empty_history_allows_initial_recovery(self):
        self.assertEqual(recovery_attempt_gate([],NOW),(True,'recovery_allowed'))
    def test_unavailable_and_invalid_history_fail_closed(self):
        for rows in (None,{},[None],[{}],[{'status':'completed','conclusion':'failure','updatedAt':'bad'}]):
            self.assertFalse(recovery_attempt_gate(rows,NOW)[0])
    def test_future_timestamp_fails_closed(self):
        self.assertEqual(recovery_attempt_gate([self.row(-20)],NOW),(False,'invalid_run_timestamp'))

if __name__=='__main__':unittest.main()
