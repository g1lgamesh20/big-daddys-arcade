import unittest
from duel_operator_release_gate import gate_operator_result

DUEL = dict(id="00000000-0000-4000-8000-000000000123", status="accepted",
            challenger_name="FO", opponent_handle="RDG", game_id=50217,
            game_name="Angler Dangler", created_at="2026-12-04T01:00:00Z",
            score_deadline="2026-12-11T05:00:00Z")
ROWS = [
    dict(id=1, name="FO", game=50217, score=11400, date="2026-12-10 22:59:58"),
    dict(id=2, name="RDG", game=50217, score=200, date="2026-12-10 22:59:59")]
NOW = "2026-12-11T14:00:00Z"


def gate(rows=ROWS, now=NOW, confirmed=True, a=11400, b=200):
    return gate_operator_result(DUEL, rows, now=now,
                                operator_confirmed=confirmed,
                                supplied_challenger_score=a,
                                supplied_opponent_score=b)


class ReleaseGateTests(unittest.TestCase):
    def test_verified_operator_review_ready(self):
        r = gate()
        self.assertTrue(r["allow"])
        self.assertEqual(r["score_ids"], ["1", "2"])
        self.assertEqual(r["announcement"]["outcome"], "challenger_win")

    def test_operator_confirmation_required(self):
        self.assertEqual(gate(confirmed=False)["reason"], "operator-confirmation-required")

    def test_wrong_manually_entered_score_rejected(self):
        self.assertEqual(gate(a=99999)["reason"], "operator-scores-do-not-match-approved-feed")

    def test_pending_approval_holds(self):
        self.assertEqual(gate(rows=ROWS[:1])["reason"], "awaiting-approval-reconciliation")

    def test_friday_nine_gate(self):
        self.assertEqual(gate(now="2026-12-11T13:59:59Z")["reason"],
                         "before-friday-announcement")

    def test_reject_boolean_scores(self):
        self.assertEqual(gate(a=True)["reason"], "invalid-operator-scores")

    def test_deterministic_preview(self):
        self.assertEqual(gate(), gate())


if __name__ == "__main__":
    unittest.main()
