import unittest
from audit_iscored_integration import audit, report_markdown, room_from_rules

def game(gid, kind=None, direction=None, tags=None):
    return dict(gameID=gid, gameName=f"Game {gid}", RoomID=1118,
                ScoreType=kind, SortAscending=direction, tags=tags)

def score(gid, player, value):
    return dict(game=gid, name=player, gameName=f"Game {gid}", score=value, id=1, date="2026-12-21", email="private@example.test")

class TestAudit(unittest.TestCase):
    def setUp(self):
        self.room = [game(1,"time","ascending",'["Driving"]'), game(2), game(3,"winslosses"),
                     game(4,None,"ascending"), game(5)]
        self.flat = {"scores":[score(1,"ALICE",6012),score(1,"BOB",6010),
                               score(2,"ALICE",900),score(2,"BOB",100),
                               score(4,"ALICE",79), score(4,"BOB",90)]}
    def run_audit(self):
        return audit(self.room,self.flat,{"1":"Time","2":"Points","9":"Historical"},{},minimum=1)
    def test_mismatches_and_catalog(self):
        result=self.run_audit()
        self.assertEqual(result["champion_mismatch_ids"],["1","4"])
        self.assertEqual(result["active_without_approved_numeric_scores"],2)
        self.assertEqual(result["catalog_missing_active"],["3","4","5"])
        self.assertEqual(result["catalog_not_in_room"],["9"])
        self.assertEqual(result["tagged_games"],1)
        self.assertIn("0:06.010",report_markdown(result))
        self.assertNotIn("ALICE",str(result))
        self.assertNotIn("private@",str(result))
        self.assertEqual(result["special_scoring"][1]["status"],"unverified_win_loss_rule")
    def test_ties_and_single_player(self):
        self.flat["scores"]=[score(1,"A",6010),score(1,"B",6010),score(4,"A",79)]
        self.assertEqual(self.run_audit()["champion_mismatch_ids"],[])
    def test_snapshot_mode(self):
        rules={"1":{"name":"Timer","score_type":"time","sort_ascending":True}}
        result=audit(room_from_rules(rules), {"scores":self.flat["scores"][:2]}, {}, rules, minimum=1, tags_available=False)
        self.assertEqual(result["champion_mismatch_ids"],["1"])
        self.assertIsNone(result["tagged_games"])
        self.assertIn("not checked in snapshot mode",report_markdown(result))
    def test_reject_invalid(self):
        self.room[0]["RoomID"]=9
        with self.assertRaises(ValueError):
            self.run_audit()
        self.room[0]["RoomID"]=1118
        self.flat["scores"]=[]
        with self.assertRaises(ValueError):
            self.run_audit()

if __name__=="__main__":
    unittest.main()
