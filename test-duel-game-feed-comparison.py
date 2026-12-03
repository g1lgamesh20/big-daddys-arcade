#!/usr/bin/env python3
"""Offline regression tests for read-only Duel game catalog comparison."""
import unittest
from compare_duel_games_to_iscored import compare

class ComparisonTests(unittest.TestCase):
    def setUp(self):
        self.catalog={"games":{"49991":"Dig Dug","49992":"Frogger","49994":"PAC-MAN","1":"Test Game","50000":"Excluded"}}
        self.pool={"excluded_game_ids":["50000"]}

    def test_matches_mismatch_and_absence(self):
        raw={"scores":[
            {"game":49991,"gameName":"Dig Dug","name":"DON","score":12345},
            {"game":"49994","gameName":"Pac Man","name":"ABC","score":12},
            {"game":49991,"gameName":"Dig Dug","name":"XYZ","score":3},
            {"game":True,"gameName":"Invalid"},
            {"game":49992,"gameName":""},
        ]}
        report=compare(self.catalog,self.pool,raw)
        self.assertEqual(report["candidates"],3)
        self.assertEqual(report["seen_in_score_feed"],2)
        self.assertEqual(report["unseen_in_score_feed"],1)
        self.assertEqual(report["name_disagreements"],1)
        self.assertNotIn("DON",str(report))
        self.assertNotIn("12345",str(report))
        self.assertEqual([r["game_id"] for r in report["games"]],["49991","49992","49994"])

    def test_invalid_payload(self):
        with self.assertRaises(ValueError):
            compare(self.catalog,self.pool,{"games":[]})

if __name__=="__main__":
    unittest.main()
