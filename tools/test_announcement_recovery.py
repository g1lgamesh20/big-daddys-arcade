#!/usr/bin/env python3
"""Offline notification recovery tests; no live push or iScored calls."""
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import announcement_recovery as a
from send_holiday_event_push import event_idempotency_key

class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.day = dt.date(2026, 12, 31)
        self.write("player-birthdays.json", {"effective_from":"2026-12-11","birthdays":{}})
        self.write("holiday-notification-state.json", {"schema_version":1,"accepted":{}})
        self.write("thursday-notification-state.json", {"announced_weeks":[]})
        self.write("thursday-challenge.json", {"week":str(self.day),"status":"live","game":"Super Mario Bros."})

    def write(self, name, data):
        (self.root/name).write_text(json.dumps(data))

    def now(self, h, m=0, day=None):
        return dt.datetime.combine(day or self.day, dt.time(h,m), a.NY)

    def test_actual_missed_new_years_eve_and_thursday(self):
        self.assertEqual(a.due(self.root,self.now(9,14)),{})
        self.assertEqual(a.due(self.root,self.now(9,15)),{"holiday-event-push.yml":"holiday","thursday-challenge.yml":"notification"})
        self.assertEqual(a.due(self.root,self.now(23,1)),{"thursday-challenge.yml":"notification"})
        self.assertEqual(a.due(self.root,self.now(10,day=dt.date(2027,1,1))),{})

    def test_ledger_not_green_workflow_controls_dedupe(self):
        day=str(self.day)
        key=event_idempotency_key(self.day,"new_year")
        self.write("holiday-notification-state.json",{"schema_version":1,"accepted":{key:{"date":day,"kind":"new_year","accepted_at":self.now(10).isoformat()}}})
        self.write("thursday-notification-state.json",{"announced_weeks":[day]})
        self.assertEqual(a.due(self.root,self.now(11)),{})
        self.write("player-birthdays.json",{"effective_from":"2026-12-11","birthdays":{"TEST":"12-31"}})
        self.assertEqual(a.due(self.root,self.now(11)),{"holiday-event-push.yml":"holiday"})

    def test_unpublished_selection_requires_existing_builder(self):
        self.write("thursday-challenge.json",{"week":"2026-12-24","status":"live","game":"Wrong week"})
        self.assertEqual(a.due(self.root,self.now(10))["thursday-challenge.yml"],"build")
        self.write("thursday-challenge.json",{"week":str(self.day),"status":"frozen","event":"fight_club"})
        self.assertEqual(a.due(self.root,self.now(10))["thursday-challenge.yml"],"notification")
        olympics=dt.date(2027,3,25)
        self.write("thursday-challenge.json",{"week":str(olympics),"status":"frozen","event":"arcade_olympics"})
        self.assertEqual(a.due(self.root,self.now(10,day=olympics))["thursday-challenge.yml"],"notification")

    def test_summer_eastern_window(self):
        summer=dt.date(2027,7,4)
        self.assertEqual(a.due(self.root,self.now(9,14,summer).astimezone(a.UTC)),{})
        self.assertEqual(a.due(self.root,self.now(9,15,summer).astimezone(a.UTC)),{"holiday-event-push.yml":"holiday"})

    def test_history_early_skip_pending_and_cooldown(self):
        now=self.now(11)
        def result(rows, total=None):
            return a.recovery_allowed("test/repo","holiday-event-push.yml",now,api=lambda _:{"workflow_runs":rows,"total_count":len(rows) if total is None else total})
        def row(h,m,status="completed"):
            return {"event":"schedule","head_branch":"main","status":status,"updated_at":self.now(h,m).isoformat()}
        self.assertEqual(result([row(3,27)]),(True,"missing_acceptance"))
        self.assertEqual(result([row(10,35)]),(False,"recent_attempt"))
        self.assertEqual(result([row(10,15)]),(True,"missing_acceptance"))
        self.assertEqual(result([row(10,35,"queued")]),(False,"primary_pending"))
        self.assertEqual(result([]),(True,"missing_acceptance"))
        with self.assertRaises(RuntimeError):result([],1)

    def test_notification_only_workflow_skips_source_and_result_steps(self):
        workflow=(a.ROOT/".github/workflows/thursday-challenge.yml").read_text()
        for step in ("Build or refresh featured game", "Persist Fight Club decision before announcement", "Send Friday champion or Fight Club result"):
            self.assertIn("- name: "+step+"\n        if: inputs.send_missed_thursday_push != true",workflow)
        watchdog=(a.ROOT/".github/workflows/score-refresh-backstop.yml").read_text().split("  maybe-announcements:",1)[1]
        self.assertIn("-f send_missed_thursday_push=true",watchdog)
        self.assertIn("-f send_push=true",watchdog)
        self.assertNotIn("ONESIGNAL_REST_API_KEY",watchdog)

    def test_bad_ledger_fails_closed(self):
        self.write("holiday-notification-state.json",{"schema_version":1,"accepted":{"bad":{}}})
        with self.assertRaises(ValueError):a.due(self.root,self.now(10))
        
if __name__ == "__main__":
    unittest.main()
