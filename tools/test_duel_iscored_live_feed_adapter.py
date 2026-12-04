import unittest
from duel_iscored_live_feed_adapter import approved_feed_evidence, preview_existing_duel

DUEL = dict(id="00000000-0000-4000-8000-000000000123", status="accepted",
            challenger_name="FO", opponent_handle="RDG", game_id=50217,
            created_at="2026-12-04T01:00:00+00:00",
            score_deadline="2026-12-11T05:00:00+00:00")
NOW = "2026-12-11T14:00:00+00:00"


def row(sid, name, points, date, game=50217):
    return dict(id=sid, name=name, score=points, date=date, game=game)


class LiveFeedAdapterTests(unittest.TestCase):
    def test_central_winter_cutoff_and_late_approval(self):
        rows = [row(1, "FO", 100, "2026-12-10 22:59:59"),
                row(2, "RDG", 200, "2026-12-10 22:59:58"),
                row(3, "FO", 9999, "2026-12-10 23:00:00")]
        result = preview_existing_duel(DUEL, rows, now=NOW)
        self.assertEqual(result["reason"], "both-verified")
        self.assertEqual(result["winner"], "RDG")
        self.assertEqual(result["challenger_score_id"], "1")

    def test_missing_score_holds_without_reconciliation(self):
        result = preview_existing_duel(DUEL, [row(1, "FO", 100, "2026-12-10 22:59:59")], now=NOW)
        self.assertEqual(result["reason"], "awaiting-approval-reconciliation")

    def test_ghost_requires_explicit_reconciliation(self):
        result = preview_existing_duel(DUEL, [row(1, "FO", 100, "2026-12-10 22:59:59")],
                                       now=NOW, approvals_reconciled=True)
        self.assertEqual(result["reason"], "ghost")

    def test_invalid_date_rejected(self):
        with self.assertRaises(ValueError):
            approved_feed_evidence([row(1, "FO", 100, "invalid")])

    def test_nonaccepted_duel_rejected(self):
        with self.assertRaises(ValueError):
            preview_existing_duel({**DUEL, "status": "declined"}, [], now=NOW)


if __name__ == "__main__":
    unittest.main()
