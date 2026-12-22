import unittest
from game_eligibility import allowed_game_ids, playable_ids

def fixture():
    return {'schema_version':1,'active_ids':['1','10','11','12','13','14','15','16'],
            'unavailable_tag_ids':['15'],'games':{
              '1':{'tags':[]}, '10':{'tags':['Pinball']},
              '11':{'tags':['Challenge Excluded','Arcade']},
              '12':{'tags':['unplayable']}, '13':{'tags':['UNPLAYABLE','Challenge Excluded']},
              '14':{'tags':['NES']}, '15':{'tags':[]}}}
class EligibilityTest(unittest.TestCase):
    def test_daily_wide_open_but_playable(self):
        self.assertEqual(playable_ids(fixture(),'daily'),{'10','11','14'})
    def test_regular_challenges(self):
        for event in ('thursday','monthly'):
            self.assertEqual(playable_ids(fixture(),event),{'10','14'})
    def test_unplayable_all_selections(self):
        for event in ('daily','thursday','monthly','seasonal','fight_club','duel'):
            self.assertFalse(playable_ids(fixture(),event)&{'1','12','13','15','16'})
    def test_cannot_select_unknown_or_absent(self):
        self.assertEqual(allowed_game_ids(['10','99','15','16'],'daily',data=fixture()),{'10'})
    def test_bad_data_fails_closed(self):
        for value in ({}, {'schema_version':1,'games':{},'active_ids':[],'unavailable_tag_ids':[]}):
            with self.assertRaises(ValueError):
                playable_ids(value,'daily')
if __name__=='__main__':unittest.main()
