"""Boundary and safety regression tests for Duel policy (offline only)."""
import unittest
from duel_verified_policy import decide_result, first_approved_score

ISSUED = "2026-12-04T01:57:20.807922+00:00"
DEADLINE = "2026-12-11T05:00:00+00:00"
BEFORE = "2026-12-05T12:00:00+00:00"
AFTER = "2026-12-11T05:01:00+00:00"


def entry(sid, name, points, submitted, game="50217"):
    return {"score_id": str(sid), "name": name, "game": game,
            "score": points, "date": submitted}


def decide(entries, now=BEFORE, reconciled=False):
    return decide_result(challenger="FO", opponent="RDG", game_id="50217",
                         issued_at=ISSUED, deadline=DEADLINE, now=now,
                         approved_scores=entries, approvals_reconciled=reconciled)


class DuelBoundaries(unittest.TestCase):
    def test_issued_at_inclusive(self):
        a = entry(1, "FO", 100, ISSUED)
        b = entry(2, "RDG", 200, "2026-12-04T02:00:00Z")
        self.assertEqual(decide([a, b])["winner"], "RDG")

    def test_deadline_exclusive(self):
        a = entry(1, "FO", 100, "2026-12-11T04:59:59.999999+00:00")
        b = entry(2, "RDG", 200, DEADLINE)
        self.assertEqual(decide([a, b], now=AFTER)["reason"],\n                         "awaiting-approval-reconciliation")\n        result = decide([a, b], now=AFTER, reconciled=True)
        self.assertEqual(result["reason"], "ghost")
        self.assertIsNone(result["opponent_score"])

    def test_approval_after_deadline_counts_submission_before_deadline(self):
        # Evidence becomes available later; eligibility is based on submission.
        a = entry(1, "FO", 100, "2026-12-11T04:59:59+00:00")
        b = entry(2, "RDG", 200, "2026-12-11T04:59:58+00:00")
        self.assertEqual(decide([a, b], now=AFTER)["reason"], "both-verified")

    def test_same_second_tie_break_by_score_id_not_points(self):
        when = "2026-12-04T02:00:00+00:00"
        a = entry("100", "FO", 1, when)
        later = entry("200", "FO", 9999, when)
        b = entry("300", "RDG", 2, when)
        self.assertEqual(decide([later, b, a])["winner"], "RDG")

    def test_zero_is_valid_verified_score_not_missing(self):
        a = entry(1, "FO", 0, "2026-12-04T02:00:00Z")
        b = entry(2, "RDG", 2, "2026-12-04T02:01:00Z")
        self.assertEqual(decide([a, b])["challenger_score"], 0)

    def test_reject_negative_and_boolean_score(self):
        for value in [-1, True]:
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    decide([entry(1, "FO", value, "2026-12-04T02:00:00Z")])

    def test_invalid_window_rejected(self):
        with self.assertRaises(ValueError):
            first_approved_score([], player="FO", game_id="50217",
                                 issued_at=DEADLINE, deadline=ISSUED)

    def test_offset_normalization_across_dst(self):
        # A summer Chicago submission is CDT (-05), New York is EDT (-04).
        summer_start = "2026-07-02T20:00:00-04:00"
        summer_end = "2026-07-03T00:00:00-04:00"
        found = first_approved_score(
            [entry(1, "FO", 100, "2026-07-02T19:30:00-05:00")],
            player="FO", game_id="50217",
            issued_at=summer_start, deadline=summer_end)
        self.assertIsNotNone(found)


if __name__ == "__main__":
    unittest.main()
