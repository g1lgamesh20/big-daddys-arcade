import unittest
from duel_live_result_rehearsal import rehearse_live_duel, friday_announcement_at

DUEL = dict(id="00000000-0000-4000-8000-000000000123",
            status="accepted", challenger_name="FO", opponent_handle="RDG",
            game_id=50217, game_name="Angler Dangler",
            created_at="2026-12-04T01:00:00+00:00",
            score_deadline="2026-12-11T05:00:00+00:00")
ROWS = [
    dict(id=1, name="FO", game=50217, score=11400, date="2026-12-10 22:59:58"),
    dict(id=2, name="RDG", game=50217, score=200, date="2026-12-10 22:59:59"),
]
FRIDAY = "2026-12-11T14:00:00Z"


class RehearsalTests(unittest.TestCase):
    def test_friday_eastern_winter_and_summer(self):
        self.assertEqual(friday_announcement_at(DUEL["score_deadline"]),
                         "2026-12-11T09:00:00-05:00")
        self.assertEqual(friday_announcement_at("2026-07-10T04:00:00Z"),
                         "2026-07-10T09:00:00-04:00")

    def test_ready_verified_scores_and_roast(self):
        result = rehearse_live_duel(DUEL, ROWS, now=FRIDAY)
        self.assertEqual(result["decision"], "READY_FOR_OPERATOR_REVIEW")
        self.assertEqual(result["outcome"], "challenger_win")
        self.assertEqual(result["score_ids"], ["1", "2"])
        self.assertEqual(result["event_key"], "duel-public:" + DUEL["id"] + ":completed")
        self.assertIn("11,400", result["body"])

    def test_stable_retries(self):
        self.assertEqual(rehearse_live_duel(DUEL, ROWS, now=FRIDAY),
                         rehearse_live_duel(DUEL, ROWS, now=FRIDAY))

    def test_before_nine_holds(self):
        result = rehearse_live_duel(DUEL, ROWS, now="2026-12-11T13:59:59Z")
        self.assertEqual(result["reason"], "before-friday-announcement")

    def test_pending_approval_holds(self):
        result = rehearse_live_duel(DUEL, ROWS[:1], now=FRIDAY)
        self.assertEqual(result["reason"], "awaiting-approval-reconciliation")

    def test_ghost_not_sent_through_two_score_finalizer(self):
        result = rehearse_live_duel(DUEL, ROWS[:1], now=FRIDAY,
                                    approvals_reconciled=True)
        self.assertEqual(result["reason"], "requires-operator-and-server-outcome-extension")

    def test_zero_scores_not_invented(self):
        result = rehearse_live_duel(DUEL, [], now=FRIDAY,
                                    approvals_reconciled=True)
        self.assertEqual(result["decision"], "HOLD")

    def test_wrong_deadline_rejected(self):
        with self.assertRaises(ValueError):
            friday_announcement_at("2026-12-11T06:00:00Z")


if __name__ == "__main__":
    unittest.main()
