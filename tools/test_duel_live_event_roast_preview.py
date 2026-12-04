import unittest
from duel_live_event_roast_preview import preview_live_completed_event

ID = "00000000-0000-4000-8000-000000000123"
BASE = dict(duel_id=ID, event_key="duel-public:"+ID+":completed",
            event_type="completed", challenger_name="FO", opponent_name="RDG",
            game_name="Angler Dangler", challenger_score=200,
            opponent_score=11400, winner_name="RDG",
            push_claimed_at=None, push_delivered_at=None)


class LiveEventPreviewTests(unittest.TestCase):
    def preview(self, **changes):
        return preview_live_completed_event({**BASE, **changes}, evidence_confirmed=True)

    def test_backfire_with_real_event_key(self):
        r = self.preview()
        self.assertEqual(r["outcome"], "opponent_win")
        self.assertEqual(r["event_key"], BASE["event_key"])
        self.assertIn("11,400", r["body"])
        self.assertEqual(r["delivery_mode"], "PREVIEW_ONLY")

    def test_deterministic_copy(self):
        self.assertEqual(self.preview(), self.preview())

    def test_challenger_win(self):
        self.assertEqual(self.preview(challenger_score=12000, opponent_score=300,
                                      winner_name="FO")["outcome"], "challenger_win")

    def test_tie(self):
        self.assertEqual(self.preview(challenger_score=500, opponent_score=500,
                                      winner_name=None)["outcome"], "tie")

    def test_reject_unconfirmed_evidence(self):
        with self.assertRaises(ValueError):
            preview_live_completed_event(BASE)

    def test_reject_noncanonical_key(self):
        with self.assertRaises(ValueError):
            self.preview(event_key="duel-result:"+ID)

    def test_reject_wrong_winner(self):
        with self.assertRaises(ValueError):
            self.preview(winner_name="FO")

    def test_reject_missing_score(self):
        with self.assertRaises(ValueError):
            self.preview(opponent_score=None)

    def test_reject_already_claimed(self):
        with self.assertRaises(ValueError):
            self.preview(push_claimed_at="2026-12-04T12:00:00Z")

    def test_reject_already_delivered(self):
        with self.assertRaises(ValueError):
            self.preview(push_delivered_at="2026-12-04T12:00:00Z")

    def test_reject_wrong_event_type(self):
        with self.assertRaises(ValueError):
            self.preview(event_type="accepted")


if __name__ == "__main__":
    unittest.main()
