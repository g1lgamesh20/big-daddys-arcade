import unittest
from duel_existing_event_roast_preview import preview_completed_public_event

ID = "00000000-0000-4000-8000-000000000099"
BASE = {"duel_id": ID, "event_key": "duel-public:" + ID + ":completed",
        "event_type": "completed", "challenger_name": "FO",
        "opponent_name": "RDG", "game_name": "ANGLER DANGLER",
        "challenger_score": 200, "opponent_score": 11400,
        "winner_name": "RDG", "push_delivered_at": None}


class ExistingEventRoastTests(unittest.TestCase):
    def test_backfire(self):
        msg = preview_completed_public_event(BASE)
        self.assertEqual(msg["outcome"], "opponent_win")
        self.assertIn("RDG", msg["body"])
        self.assertEqual(msg["mode"], "PREVIEW_ONLY")

    def test_stable_copy(self):
        self.assertEqual(preview_completed_public_event(BASE),
                         preview_completed_public_event(dict(BASE)))

    def test_challenger_win(self):
        e = {**BASE, "challenger_score": 15000, "winner_name": "FO"}
        self.assertEqual(preview_completed_public_event(e)["outcome"], "challenger_win")

    def test_tie(self):
        e = {**BASE, "challenger_score": 11400, "winner_name": None}
        self.assertEqual(preview_completed_public_event(e)["outcome"], "tie")

    def test_reject_wrong_event_key(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "event_key": "duel-result:" + ID})

    def test_reject_delivered_event(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "push_delivered_at": "2026-12-04T12:00:00Z"})

    def test_reject_wrong_winner(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "winner_name": "FO"})

    def test_reject_missing_score(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "opponent_score": None})

    def test_reject_invalid_uuid(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "duel_id": "bad"})

    def test_reject_non_completed(self):
        with self.assertRaises(ValueError):
            preview_completed_public_event({**BASE, "event_type": "accepted"})


if __name__ == "__main__":
    unittest.main()
