"""Tests for review-only iScored Duel roster SQL generator."""
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("roster", ROOT / "scripts/build_duel_roster_sql.py")
roster = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(roster)

class RosterTests(unittest.TestCase):
    def test_deduplicates_and_sorts(self):
        self.assertEqual(roster.extract_handles({"standings":[{"player":"ZED"},{"player":"ACE"},{"player":"ACE"}]}),["ACE","ZED"])
    def test_rejects_empty(self):
        with self.assertRaises(ValueError):
            roster.extract_handles({"standings":[]})
    def test_rejects_injection_and_bad_handles(self):
        for bad in ("A';drop table players;--","lower"," A","A ",""):
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                roster.extract_handles({"standings":[{"player":bad}]})
    def test_sql_is_review_only_and_never_deletes(self):
        sql=roster.render_sql(["ACE","ZED"])
        self.assertIn("REVIEW ONLY",sql)
        self.assertIn("on conflict(iscored_handle)",sql)
        self.assertNotIn("delete from",sql.lower())
        self.assertNotIn("arcade_private",sql)
    def test_real_standings(self):
        import json
        handles=roster.extract_handles(json.loads((ROOT/"legends.json").read_text()))
        self.assertGreater(len(handles),0)
        self.assertIn("DON",handles)

if __name__=="__main__":
    unittest.main()
