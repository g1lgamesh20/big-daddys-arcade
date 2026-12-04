import unittest
from duel_notification_rehearsal import rehearse

BASE = {
    "event_key": "duel-result:sample-2", "duel_id": "sample-2",
    "reason": "both-verified", "challenger_handle": "FO",
    "opponent_handle": "RDG", "winner": "RDG",
    "challenger_score": 200, "opponent_score": 11400,
    "status": "completed", "outbox_event_type": "completed",
    "delivered_at": None, "delivery_hold_reason": None,
    "claimed_at": None, "frozen_title": None, "frozen_body": None,
}

class RehearsalTests(unittest.TestCase):
    def run_preview(self, row=None, **kw):
        return rehearse(BASE if row is None else row, game_name="ANGLER DANGLER", **kw)

    def test_complete_backfire_flow(self):
        r = self.run_preview()
        self.assertEqual(r["mode"], "NO_SEND_REHEARSAL")
        self.assertEqual(r["outcome"], "opponent_win")
        self.assertIn("11,400", r["frozen"]["frozen_body"])
        self.assertEqual(r["simulated_delivery"]["action"], "SIMULATED_ACK")
        self.assertEqual(r["frozen"]["provider_idempotency_key"],
                         "duel-notification:duel-result:sample-2")

    def test_stable_frozen_copy(self):
        self.assertEqual(self.run_preview()["frozen"], self.run_preview()["frozen"])

    def test_timeout_holds(self):
        r = self.run_preview(provider_outcome="timeout_unknown")
        self.assertEqual(r["simulated_delivery"]["action"], "HOLD_FOR_RECONCILIATION")

    def test_explicit_rejection(self):
        self.assertEqual(self.run_preview(provider_outcome="rejected")["simulated_delivery"]["action"],
                         "SIMULATED_FAIL")

    def test_preexisting_hold_rejected(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "delivery_hold_reason": "provider timeout"})

    def test_delivered_rejected(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "delivered_at": "2026-12-04T10:00:00Z"})

    def test_preexisting_frozen_copy_rejected(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "frozen_title": "changed!"})

    def test_preexisting_claim_rejected(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "claimed_at": "2026-12-04T10:00:00Z"})

    def test_unreconciled_ghost_blocked(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "reason": "ghost", "winner": "FO",
                              "challenger_score": 200, "opponent_score": None})

    def test_invalid_result_rejected(self):
        with self.assertRaises(ValueError):
            self.run_preview({**BASE, "winner": "FO"})

if __name__ == "__main__":
    unittest.main()
