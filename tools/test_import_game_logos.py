#!/usr/bin/env python3
"""Regression tests for secure, additive iScored artwork metadata imports."""
import unittest
from import_game_logos import merge, rows_from
from sync_game_catalog import merge_full_game_list

class LogoImportTests(unittest.TestCase):
    def test_community_and_custom_art(self):
        m={'49994':'/images/games/game49994'}
        rows=[
            {'RoomID':1118,'GameID':49994,'GameLogo':'/images/games/game49994'},
            {'RoomID':1118,'GameID':101601,'GameLogo':'/community/images/games/game2781'},
        ]
        out, report=merge(m,rows)
        self.assertEqual(out['101601'],'/community/images/games/game2781')
        self.assertEqual(report['changed'],1)
        self.assertEqual(report['total_mapped'],2)

    def test_partial_export_keeps_existing(self):
        out,_=merge({'49994':'/images/games/game49994'},
            [{'GameID':101601,'GameLogo':'/community/images/games/game2781'}])
        self.assertIn('49994',out)

    def test_invalid_or_foreign_entries_skipped(self):
        out,report=merge({},[
            {'GameID':10,'GameLogo':'https://evil.test/bad.png'},
            {'GameID':11,'GameLogo':'/images/games/game11?token=x'},
            {'GameID':12,'GameLogo':'/community/images/games/game12','RoomID':9999},
            {'GameID':13,'GameLogo':'/images/games/game13','RoomID':1118},
        ])
        self.assertEqual(out,{'13':'/images/games/game13'})
        self.assertEqual(report['other_room'],1)
        self.assertEqual(report['invalid'],2)

    def test_missing_logo_doesnt_overwrite(self):
        old={'49994':'/images/games/game49994'}
        out,report=merge(old,[{'GameID':49994,'GameLogo':None},
                                {'GameID':101601,'GameLogo':'/community/images/games/game2781'}])
        self.assertEqual(out['49994'],old['49994'])
        self.assertEqual(report['missing_logo'],1)

    def test_conflicting_duplicate_rejected(self):
        with self.assertRaisesRegex(ValueError,'Conflicting'):
            merge({},[{'GameID':1,'GameLogo':'/images/games/game1'},
                      {'GameID':1,'GameLogo':'/images/games/game2'}])

    def test_no_valid_rows_rejected(self):
        with self.assertRaisesRegex(ValueError,'No valid'):
            merge({},[{'GameID':1,'GameLogo':None}])

    def test_real_iscored_lowercase_game_id_and_blank_art(self):
        rows=[
            {'gameID':50322,'gameName':'ROLLING THUNDER 2','RoomID':1118,'GameLogo':'/images/games/game50322'},
            {'gameID':114096,'gameName':"Michael Jackson's Moonwalker",'RoomID':1118,'GameLogo':'/community/images/games/game4823'},
            {'gameID':50323,'gameName':'NO ART','RoomID':1118,'GameLogo':''},
        ]
        out,report=merge({'50323':'/images/games/game50323'},rows)
        self.assertEqual(out['50322'],'/images/games/game50322')
        self.assertEqual(out['114096'],'/community/images/games/game4823')
        self.assertEqual(out['50323'],'/images/games/game50323')
        self.assertEqual(report['missing_logo'],1)
        self.assertEqual(rows_from({'gameID':50322}),[{'gameID':50322}])

    def test_common_wrappers(self):
        for key in ('games','Games','rows','data','result'):
            self.assertEqual(rows_from({key:[{'GameID':1}]}),[{'GameID':1}])
        self.assertEqual(rows_from({'GameID':1}),[{'GameID':1}])

class FullGameListTests(unittest.TestCase):
    def test_adds_games_without_scores_and_preserves_settings(self):
        catalog={'games':{'1':'OLD'},'excluded_game_ids':['1'],'operator_labels':{'1':'PINBALL'}}
        inventory={'games':{'1':'OLD'}}
        rows=[{'GameID':2,'gameName':'NEW GAME','RoomID':1118,'GameLogo':'/images/games/game2'},
              {'GameID':3,'gameName':'FOREIGN','RoomID':9999},
              {'GameID':1,'gameName':'RENAMED','RoomID':1118}]
        c,i,report=merge_full_game_list(catalog,inventory,rows)
        self.assertEqual(c['games'],{'1':'OLD','2':'NEW GAME'})
        self.assertEqual(i['games'],{'1':'OLD','2':'NEW GAME'})
        self.assertEqual(c['excluded_game_ids'],['1'])
        self.assertEqual(c['operator_labels'],{'1':'PINBALL'})
        self.assertEqual(report['unique_games'],2)
        self.assertNotIn('2',catalog['games'])

    def test_rejects_unusable_feed_without_mutating_inputs(self):
        with self.assertRaisesRegex(ValueError,'No valid games'):
            merge_full_game_list({'games':{}},{'games':{}},[{'GameID':3,'gameName':'FOREIGN','RoomID':9999}])

if __name__=='__main__':
    unittest.main()
