import unittest
from duel_no_send_worker import NoSendWorker

EVENT = {"event_key": "duel-result:test", "frozen_title": "DUEL!",
         "frozen_body": "FO DEFEATS RDG!", "claim_token": "worker-1",
         "attempt_count": 1}

class NoSendWorkerTests(unittest.TestCase):
    def test_accepted_simulated(self):
        w = NoSendWorker()
        r = w.preview(EVENT, claim_token="worker-1")
        self.assertEqual(r["action"], "SIMULATED_ACK")
        self.assertEqual(w.provider_calls, 1)
        self.assertTrue(r["provider_id"].startswith("NO-SEND:"))

    def test_rejected_simulated(self):
        r = NoSendWorker().preview(EVENT, claim_token="worker-1",
                                   provider_outcome="rejected")
        self.assertEqual(r["action"], "SIMULATED_FAIL")

    def test_timeout_is_held_not_retried_blindly(self):
        r = NoSendWorker().preview(EVENT, claim_token="worker-1",
                                   provider_outcome="timeout_unknown")
        self.assertEqual(r["action"], "HOLD_FOR_RECONCILIATION")

    def test_stale_claim_rejected(self):
        w = NoSendWorker()
        with self.assertRaises(ValueError):
            w.preview(EVENT, claim_token="worker-2")
        self.assertEqual(w.provider_calls, 0)

    def test_unfrozen_event_rejected(self):
        with self.assertRaises(ValueError):
            NoSendWorker().preview({**EVENT, "frozen_body": None},
                                    claim_token="worker-1")

    def test_unknown_provider_status_rejected(self):
        with self.assertRaises(ValueError):
            NoSendWorker().preview(EVENT, claim_token="worker-1",
                                    provider_outcome="surprise")

if __name__ == "__main__":
    unittest.main()
