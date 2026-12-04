"""Offline regression tests for read-only Duel policy; no production effects."""
import unittest
from duel_verified_policy import decide_result, first_approved_score

ISSUED = "2026-12-04T01:56:44+00:00"  # Dec 3 20:56 ET
DEADLINE = "2026-12-11T05:00:00+00:00"
BEFORE = "2026-12-05T00:00:00+00:00"
AFTER = "2026-12-11T05:00:00+00:00"


def score(sid, name, game, points, time):
    return {"score_id": str(sid), "name": name, "game": str(game),
            "score": points, "date": time}


class DuelPolicyTests(unittest.TestCase):
    def decide(self, scores, now=BEFORE, game="50217", challenger="FO", opponent="RDG", reconciled=False):
        return decide_result(challenger=challenger, opponent=opponent,
                             game_id=game, issued_at=ISSUED,
                             deadline=DEADLINE, now=now,
                             approved_scores=scores, approvals_reconciled=reconciled)

    def test_real_world_angler_dangler_eastern_normalized(self):
        scores = [
            score(393098, "FO", 50217, 11400, "2026-12-03T21:21:57-05:00"),
            score(393097, "RDG", 50217, 200, "2026-12-03T21:21:20-05:00"),
        ]
        result = self.decide(scores)
        self.assertEqual((result["status"], result["winner"], result["reason"]),
                         ("completed", "FO", "both-verified"))

    def test_kak_pod_ghost_only_after_deadline(self):
        scores = [score(393078, "KAK", 50009, 16620, "2026-12-03T21:09:29-05:00")]
        kwargs = {"game": "50009", "challenger": "KAK", "opponent": "POD"}
        self.assertEqual(self.decide(scores, **kwargs)["status"], "pending")
        self.assertEqual(self.decide(scores, now=AFTER, **kwargs)["reason"],\n                         "awaiting-approval-reconciliation")\n        result = self.decide(scores, now=AFTER, reconciled=True, **kwargs)
        self.assertEqual((result["reason"], result["winner"], result["opponent_score"]),
                         ("ghost", "KAK", None))

    def test_no_scores_expire_without_winner(self):
        self.assertEqual(self.decide([], now=AFTER)["status"], "pending")\n        self.assertEqual(self.decide([], now=AFTER, reconciled=True)["status"], "expired")

    def test_first_attempt_not_later_improvement(self):
        scores = [score(2, "FO", 50217, 9000, "2026-12-03T21:22:00-05:00"),
                  score(1, "FO", 50217, 100, "2026-12-03T21:21:00-05:00"),
                  score(3, "RDG", 50217, 200, "2026-12-03T21:23:00-05:00")]
        self.assertEqual(self.decide(scores)["winner"], "RDG")

    def test_wrong_game_and_preissued_excluded(self):
        scores = [score(1, "FO", 50217, 9000, "2026-12-03T20:00:00-05:00"),
                  score(2, "RDG", 50009, 300, "2026-12-03T21:23:00-05:00")]
        self.assertEqual(self.decide(scores)["status"], "pending")

    def test_tie_is_not_a_win(self):
        scores = [score(1, "FO", 50217, 200, "2026-12-03T21:21:00-05:00"),
                  score(2, "RDG", 50217, 200, "2026-12-03T21:22:00-05:00")]
        result = self.decide(scores)
        self.assertIsNone(result["winner"])
        self.assertEqual(result["status"], "completed")

    def test_central_and_eastern_offsets_equivalent(self):
        scores = [score(1, "FO", 50217, 10, "2026-12-03T20:21:57-06:00"),
                  score(2, "RDG", 50217, 5, "2026-12-03T21:21:20-05:00")]
        self.assertEqual(self.decide(scores)["winner"], "FO")

    def test_reject_naive_timestamps(self):
        with self.assertRaises(ValueError):
            self.decide([score(1, "FO", 50217, 5, "2026-12-03 21:21:20")])


if __name__ == "__main__":
    unittest.main()
