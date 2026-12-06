import json,tempfile,unittest
from datetime import date,datetime,timezone
from pathlib import Path
from unittest.mock import patch
import thursday_challenge as challenge
from thursday_calendar import holy_thursday,frozen_thursday,adjacent_thursdays
from unified_milestone_awards import day_for,adjacent,awards_due
from build_unified_achievement_history import consecutive_streak
class FreezeTests(unittest.TestCase):
    def test_calendar(self):
        self.assertEqual(holy_thursday(2027),date(2027,3,25))
        self.assertEqual(holy_thursday(2028),date(2028,4,13))
        self.assertFalse(frozen_thursday('2026-04-02'))
        self.assertTrue(adjacent_thursdays(date(2027,3,18),date(2027,4,1)))
        self.assertFalse(adjacent_thursdays(date(2027,3,11),date(2027,4,1)))
    def test_scheduler_no_fetch_no_winner(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            with patch.multiple(challenge,OUT=root/'out.json',STATE=root/'state.json',WINNERS=root/'winners.json'),patch.object(challenge,'fetch',side_effect=AssertionError('must not fetch')):
                for day in (25,26,31):
                    result=challenge.build(datetime(2027,3,day,15,tzinfo=timezone.utc))
                    self.assertEqual(result['status'],'frozen')
                    self.assertIsNone(result['game_id'])
                    self.assertIsNone(result['winner'])
                self.assertFalse((root/'winners.json').exists())
                self.assertIsNone(json.loads((root/'state.json').read_text())['weeks']['2027-03-25']['game_id'])
    def test_both_streak_calculators(self):
        days=['2027-03-11','2027-03-18','2027-03-25','2027-04-01']
        eligible={days[0],days[1],days[3]}
        self.assertIsNone(day_for('thursday',days[2]))
        self.assertEqual(consecutive_streak(eligible,'thursday',days),3)
        self.assertEqual(consecutive_streak({days[0],days[3]},'thursday',days),1)
        ledger={'schema_version':1,'awards':[],'verified_plays':[{'kind':'thursday','date':day,'player':'DON','event_key':'thursday:'+day} for day in days]}
        awards=awards_due(ledger,datetime(2027,4,2,tzinfo=timezone.utc))
        self.assertTrue(any(a['id']=='thursday_streak:DON:3' and a['date']==days[3] for a in awards))
        self.assertFalse(any(a['id']=='thursday_streak:DON:3' and a['date']==days[2] for a in awards))
if __name__=='__main__':unittest.main()
