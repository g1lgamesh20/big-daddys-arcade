import unittest
from duel_announcement_copy import announcement, MESSAGES

BASE = dict(challenger="FO", opponent="RDG", game="ANGLER DANGLER")

class AnnouncementTests(unittest.TestCase):
    def test_every_category_has_multiple_variants(self):
        self.assertEqual(len(MESSAGES), 8)
        self.assertTrue(all(len(lines) >= 2 for lines in MESSAGES.values()))

    def test_replay_stable(self):
        args = dict(BASE, challenger_score=11400, opponent_score=200)
        self.assertEqual(announcement("duel-result:123", "challenger_win", **args),
                         announcement("duel-result:123", "challenger_win", **args))

    def test_challenged_player_upset(self):
        r = announcement("upset", "opponent_win", **BASE,
                         challenger_score=200, opponent_score=11400)
        self.assertIn("RDG", r["body"])
        self.assertIn("11,400", r["body"])

    def test_no_roast_from_score_absence_alone(self):
        with self.assertRaises(ValueError):
            announcement("missing", "challenger_win", **BASE)

    def test_no_response_requires_named_participant(self):
        with self.assertRaises(ValueError):
            announcement("decline", "declined", **BASE, decliner="SOMEONE ELSE")

    def test_winner_must_match_scores(self):
        with self.assertRaises(ValueError):
            announcement("wrong", "challenger_win", **BASE,
                         challenger_score=200, opponent_score=11400)

    def test_tie_must_be_real(self):
        with self.assertRaises(ValueError):
            announcement("wrong-tie", "tie", **BASE,
                         challenger_score=100, opponent_score=99)

    def test_classic_chicken_retained(self):
        self.assertTrue(any("BAWKED THE BAWK" in line for line in MESSAGES["declined"]))

    def test_ghost_not_chicken(self):
        self.assertTrue(any("LAST SEEN TALKING TRASH" in line for line in MESSAGES["opponent_ghost"]))
        self.assertNotEqual(MESSAGES["declined"], MESSAGES["opponent_ghost"])

if __name__ == "__main__":
    unittest.main()
