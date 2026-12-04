import unittest
from duel_outbox_preview import preview_result

DUEL = {
    "event_key": "duel-result:sample-1", "duel_id": "sample-1",
    "reason": "both-verified", "challenger_handle": "FO",
    "opponent_handle": "RDG", "winner": "RDG",
    "challenger_score": 200, "opponent_score": 11400,
    "status": "completed", "outbox_event_type": "completed",
}

class OutboxPreviewTests(unittest.TestCase):
    def preview(self, row=None, **kwargs):
        return preview_result(row or DUEL, game_name="ANGLER DANGLER", **kwargs)

    def test_challenged_player_upset(self):
        result = self.preview()
        self.assertEqual(result["outcome"], "opponent_win")
        self.assertIn("11,400", result["body"])
        self.assertEqual(result["delivery_mode"], "PREVIEW_ONLY")

    def test_repeatable_across_retries(self):
        self.assertEqual(self.preview(), self.preview())

    def test_winner_inconsistency_rejected(self):
        with self.assertRaises(ValueError):
            self.preview({**DUEL, "winner": "FO"})

    def test_event_key_mismatch_rejected(self):
        with self.assertRaises(ValueError):
            self.preview({**DUEL, "event_key": "duel-result:other"})

    def test_nonterminal_rejected(self):
        with self.assertRaises(ValueError):
            self.preview({**DUEL, "status": "accepted"})

    def test_ghost_requires_approval_reconciliation(self):
        row = {**DUEL, "reason": "ghost", "winner": "FO",
               "challenger_score": 200, "opponent_score": None}
        with self.assertRaises(ValueError):
            self.preview(row)
        self.assertEqual(self.preview(row, approvals_reconciled=True)["outcome"],
                         "opponent_ghost")

    def test_ghost_inconsistent_winner_rejected(self):
        row = {**DUEL, "reason": "ghost", "winner": "RDG",
               "challenger_score": 200, "opponent_score": None}
        with self.assertRaises(ValueError):
            self.preview(row, approvals_reconciled=True)

    def test_no_submissions_needs_reconciliation(self):
        row = {**DUEL, "reason": "no-submissions", "status": "expired",
               "outbox_event_type": "expired", "winner": None,
               "challenger_score": None, "opponent_score": None}
        with self.assertRaises(ValueError):
            self.preview(row)
        self.assertEqual(self.preview(row, approvals_reconciled=True)["outcome"],
                         "both_no_show")

    def test_unrecognized_result_rejected(self):
        with self.assertRaises(ValueError):
            self.preview({**DUEL, "reason": "declined"})

if __name__ == "__main__":
    unittest.main()
