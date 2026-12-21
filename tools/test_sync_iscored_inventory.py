#!/usr/bin/env python3
import json
import unittest
from sync_iscored_inventory import plan, SCORING, INVENTORY, LOGOS, STATUS, TAGS

def row(gid, name, logo=None, **extra):
    return {"gameID":gid,"gameName":name,"GameLogo":logo,"RoomID":1118,"ScoreType":None,"SortAscending":None,**extra}

class SyncTest(unittest.TestCase):
    def setUp(self):
        self.old = {"schema_version":1,"games":{"1":{"name":"Old name","score_type":"points","sort_ascending":False},"2":{"name":"Absent","score_type":"points","sort_ascending":False}}}
        self.inventory = {"games":{"1":"Old name","2":"Absent","3":"Historical"}}
        self.logos = {"1":"/images/games/game1","2":"/images/games/game2","3":"/images/games/game3"}
    def runplan(self, raw):
        return plan(raw,self.old,self.inventory,self.logos,minimum=1)
    def test_add_rename_and_change_art(self):
        out,report=self.runplan([row(1,"Renamed","/community/images/games/game99",scores=[{"email":"PRIVATE"}]),row(4,"New zero-score","/images/games/game4",scores=[])])
        self.assertEqual(out[INVENTORY]["games"],{"1":"Renamed","2":"Absent","3":"Historical","4":"New zero-score"})
        self.assertEqual(out[LOGOS]["1"],"/community/images/games/game99")
        self.assertEqual(out[LOGOS]["2"],self.logos["2"])
        self.assertEqual(out[STATUS]["absent_from_current_feed_ids"],["2","3"])
        self.assertEqual(out[STATUS]["active_ids"],["1","4"])
        self.assertEqual(report["new_game_ids"],["4"])
        self.assertEqual(report["renamed_ids"],["1"])
        self.assertNotIn("PRIVATE",json.dumps(out))
        self.assertNotIn("scores",json.dumps(out))
        self.assertEqual(out[SCORING]["games"]["4"]["name"],"New zero-score")
    def test_blank_invalid_preserve_and_report(self):
        out,_=self.runplan([row(1,"Old name","https://outside.example/anything"),row(2,"Absent",""),row(4,"No art")])
        self.assertEqual(out[LOGOS],self.logos)
        self.assertEqual(out[STATUS]["retained_logo_ids"],["1","2"])
        self.assertEqual(out[STATUS]["missing_display_logo_ids"],["4"])
        self.assertEqual(out[STATUS]["invalid_source_logo_ids"],["1"])
        self.assertEqual(out[STATUS]["missing_source_logo_ids"],["2","4"])
    def test_failure_no_mutation(self):
        before=json.dumps([self.old,self.inventory,self.logos])
        bad=[[], [row(1,"Partial")], [row(1,"Duplicate"),row(1,"Duplicate")], [row(1,"A",RoomID=9),row(2,"B")], [row(1,"A",ScoreType="bad"),row(2,"B")], [row(1,"A"),{k:v for k,v in row(2,"B").items() if k!="GameLogo"}]]
        for feed in bad:
            with self.subTest(feed=feed):
                with self.assertRaises(ValueError): self.runplan(feed)
        self.assertEqual(before,json.dumps([self.old,self.inventory,self.logos]))
    def test_tag_categorization_and_changes(self):
        a,_=self.runplan([row(1,"Old name",tags='["Arcade","Driving","1 Credit"]'),
                           row(2,"Absent",tags=["TurboGrafx 16","Pinball"]),
                           row(4,"New",tags=["NES","Unknown"])])
        self.assertEqual(a[TAGS]["games"]["1"], {"tags":["1 Credit","Arcade","Driving"],"category":"Driving"})
        self.assertEqual(a[TAGS]["games"]["2"]["category"],"Pinball")
        self.assertEqual(a[TAGS]["games"]["4"]["category"],"Console")
        b,_=plan([row(1,"Old name",tags=["Arcade","Gun"]),row(2,"Absent",tags=None)],
                 self.old,a[INVENTORY],a[LOGOS],minimum=1,prior_tags=a[TAGS])
        self.assertEqual(b[TAGS]["games"]["1"]["category"],"Gun")
        self.assertEqual(b[TAGS]["games"]["2"],{"tags":[],"category":None})
        self.assertEqual(b[TAGS]["games"]["4"],a[TAGS]["games"]["4"])
        self.assertNotIn("4",b[TAGS]["active_ids"])
    def test_missing_or_invalid_tags_retain_last_known(self):
        a,_=self.runplan([row(1,"Old name",tags=["Arcade"]),row(2,"Absent",tags=["NES"])])
        b,_=plan([row(1,"Old name",tags="not JSON"),row(2,"Absent")],
                 self.old,a[INVENTORY],a[LOGOS],minimum=1,prior_tags=a[TAGS])
        self.assertEqual(a[TAGS]["games"],b[TAGS]["games"])
        self.assertEqual(b[TAGS]["unavailable_tag_ids"],["1","2"])
    def test_stable_second_run_and_return(self):
        raw=[row(1,"Renamed","/images/games/game10"),row(4,"New")]
        a,_=self.runplan(raw)
        b,report=plan(raw,a[SCORING],a[INVENTORY],a[LOGOS],minimum=1)
        self.assertEqual(a,b)
        self.assertTrue(all(not v for v in report.values()))
        c,_=plan(raw+[row(2,"Back")],b[SCORING],b[INVENTORY],b[LOGOS],minimum=1)
        self.assertNotIn("2",c[STATUS]["absent_from_current_feed_ids"])
        self.assertEqual(c[LOGOS]["2"],self.logos["2"])
if __name__=="__main__": unittest.main()
