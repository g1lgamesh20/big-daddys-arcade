import unittest
from divine_artifacts import activate
class DivineTest(unittest.TestCase):
    def test_thresholds_dedup_and_permanence(self):
        ledger={'schema_version':1,'awards':[]}
        history={'schema_version':1,'players':{'DON':{'participation':{'daily':1000,'thursday':250},'championships':{'daily':500},'longest_verified_streaks':{'daily':365}}}}
        board={'champions':[dict(rank=1,game_id=i,score_id=i+1,player='DON') for i in range(100)]}
        self.assertEqual(len(activate(ledger,history,board)),6)
        self.assertEqual(activate(ledger,history,board),[])
        self.assertEqual(activate(ledger,history,{'champions':[]}),[])
    def test_duplicate_games_and_unverified_olympics(self):
        ledger={'schema_version':1,'awards':[dict(id=str(i),type='olympic_champion',player='DON',event_year=2000+i) for i in range(5)]}
        history={'schema_version':1,'players':{}}
        board={'champions':[dict(rank=1,game_id=1,score_id=i,player='DON') for i in range(100)]}
        self.assertEqual(activate(ledger,history,board),[])
if __name__=='__main__':unittest.main()
