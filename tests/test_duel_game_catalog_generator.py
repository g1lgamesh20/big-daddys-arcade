import unittest
from scripts.build_duel_game_catalog_sql import build

class GameCatalogTests(unittest.TestCase):
 def test_escapes_names_and_disables_new_games(self):
  sql=build({"champions":[{"game_id":"50010","game":"1942"},{"game_id":9,"game":"Bob's Game"},{"game_id":"50010","game":"1942"}]})
  self.assertIn("(9, 'Bob''s Game', false)",sql)
  self.assertIn("(50010, '1942', false)",sql)
  self.assertEqual(sql.count("(50010, '1942', false)"),1)
  self.assertIn("set game_name=excluded.game_name",sql)
  self.assertNotIn("set eligible=",sql.lower())
 def test_rejects_bad_input(self):
  with self.assertRaises(ValueError):build({"champions":[]})
  with self.assertRaises(ValueError):build({"standings":[]})
  with self.assertRaises(ValueError):build({"champions":[{"game_id":"1;drop table","game":"Bad"}]})
 def test_conflicting_game_ids_fail_closed(self):
  with self.assertRaises(ValueError):
   build({"champions":[{"game_id":"42","game":"A"},{"game_id":"42","game":"B"}]})
 def test_skips_invalid_records(self):
  sql=build({"champions":[{"game_id":"2","game":"Valid"},{"game_id":"3","game":"Bad\u0000Name"}]})
  self.assertIn("Valid",sql)
  self.assertNotIn("Bad",sql)
if __name__=="__main__":unittest.main()
