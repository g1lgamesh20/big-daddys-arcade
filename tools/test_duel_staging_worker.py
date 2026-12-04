import unittest
from duel_staging_worker import StagingOnlyDuelWorker

ROW = {
    "event_key": "duel-result:staging-1", "duel_id": "staging-1",
    "reason": "both-verified", "challenger_handle": "FO",
    "opponent_handle": "RDG", "winner": "RDG",
    "challenger_score": 200, "opponent_score": 11400,
    "status": "completed", "outbox_event_type": "completed",
    "frozen_title": None, "frozen_body": None, "claimed_at": None,
    "delivered_at": None, "delivery_hold_reason": None,
}


class FakeStagingAdapter:
    def __init__(self, row=None):
        self.row = dict(ROW if row is None else row)
        self.calls = []
        self.freeze_ok = True
        self.claim_ok = True
        self.claim_other = False
        self.corrupt_copy = False
        self.ack_ok = True

    def fetch_unfrozen_result(self):
        self.calls.append("fetch")
        return self.row

    def freeze(self, key, title, body):
        self.calls.append("freeze")
        if not self.freeze_ok:
            return False
        self.row["frozen_title"] = title
        self.row["frozen_body"] = body
        self.row["provider_idempotency_key"] = "duel-notification:" + key
        return True

    def claim(self, event_key, token):
        self.calls.append("claim")
        self.last_claimed_event_key = event_key
        if not self.claim_ok:
            return None
        return {"event_key": "different" if self.claim_other else self.row["event_key"],
                "attempt_count": 1}

    def read_claimed(self, key, token):
        self.calls.append("read_claimed")
        return {"frozen_title": "CORRUPT" if self.corrupt_copy else self.row["frozen_title"],
                "frozen_body": self.row["frozen_body"],
                "provider_idempotency_key": self.row["provider_idempotency_key"]}

    def ack(self, key, token, provider_id):
        self.calls.append("ack")
        return self.ack_ok

    def fail(self, key, token, reason):
        self.calls.append("fail")
        return True

    def hold(self, key, token, reason):
        self.calls.append("hold")
        return True


class StagingWorkerTests(unittest.TestCase):
    def run_worker(self, adapter, **kwargs):
        return StagingOnlyDuelWorker(adapter).run_once(
            game_name="ANGLER DANGLER", **kwargs)

    def test_accepted_end_to_end(self):
        a = FakeStagingAdapter()
        self.assertEqual(self.run_worker(a)["state"], "SIMULATED_ACK")
        self.assertEqual(a.calls, ["fetch", "freeze", "claim", "read_claimed", "ack"])

    def test_claim_targets_frozen_event(self):
        a = FakeStagingAdapter()
        self.run_worker(a)
        self.assertEqual(a.last_claimed_event_key, ROW["event_key"])

    def test_explicit_rejection(self):
        a = FakeStagingAdapter()
        self.assertEqual(self.run_worker(a, provider_outcome="rejected")["state"],
                         "SIMULATED_FAIL")
        self.assertEqual(a.calls[-1], "fail")

    def test_ambiguous_timeout_held(self):
        a = FakeStagingAdapter()
        self.assertEqual(self.run_worker(a, provider_outcome="timeout_unknown")["state"],
                         "HELD_FOR_RECONCILIATION")
        self.assertEqual(a.calls[-1], "hold")

    def test_no_event(self):
        a = FakeStagingAdapter()
        a.fetch_unfrozen_result = lambda: None
        self.assertEqual(self.run_worker(a)["state"], "NO_ELIGIBLE_EVENT")

    def test_ghost_never_sent(self):
        a = FakeStagingAdapter({**ROW, "reason": "ghost"})
        self.assertEqual(self.run_worker(a)["state"],
                         "WAIT_FOR_APPROVAL_RECONCILIATION")
        self.assertNotIn("claim", a.calls)

    def test_frozen_event_never_overwritten(self):
        a = FakeStagingAdapter({**ROW, "frozen_title": "ALREADY"})
        self.assertEqual(self.run_worker(a)["state"], "NOT_ELIGIBLE_FOR_FREEZE")
        self.assertNotIn("freeze", a.calls)

    def test_freeze_race(self):
        a = FakeStagingAdapter()
        a.freeze_ok = False
        self.assertEqual(self.run_worker(a)["state"], "FREEZE_LOST_RACE")
        self.assertNotIn("claim", a.calls)

    def test_claim_race(self):
        a = FakeStagingAdapter()
        a.claim_ok = False
        self.assertEqual(self.run_worker(a)["state"], "CLAIM_LOST_RACE")
        self.assertNotIn("ack", a.calls)

    def test_wrong_event_held(self):
        a = FakeStagingAdapter()
        a.claim_other = True
        self.assertEqual(self.run_worker(a)["state"], "WRONG_EVENT_HELD")
        self.assertEqual(a.calls[-1], "hold")

    def test_copy_mismatch_held(self):
        a = FakeStagingAdapter()
        a.corrupt_copy = True
        self.assertEqual(self.run_worker(a)["state"], "COPY_MISMATCH_HELD")
        self.assertEqual(a.calls[-1], "hold")

    def test_ack_rejected(self):
        a = FakeStagingAdapter()
        a.ack_ok = False
        self.assertEqual(self.run_worker(a)["state"], "ACK_REJECTED")

    def test_inconsistent_winner_raises_before_freeze(self):
        a = FakeStagingAdapter({**ROW, "winner": "FO"})
        with self.assertRaises(ValueError):
            self.run_worker(a)
        self.assertNotIn("freeze", a.calls)


if __name__ == "__main__":
    unittest.main()
