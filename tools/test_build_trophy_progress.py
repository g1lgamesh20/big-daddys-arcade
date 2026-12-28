from datetime import datetime,timezone
import json, unittest
from build_trophy_progress import build, longest, ROOT
from personal_best_preview import preview
class ProgressTest(unittest.TestCase):
    def test_snapshot_verified(self):
        rd=lambda p:json.loads((ROOT/p).read_text())
        journal=rd('secret-score-evidence.json')
        out=build(journal,rd('player-birthdays.json'),rd('arcade-olympics-history.json'),rd('legends.json'),datetime.now(timezone.utc))
        self.assertEqual(out['schema_version'],1)
        for p,n in preview(journal)['counts_by_player'].items():
            self.assertEqual(out['players'][p]['personal_best_milestone'],n)
        self.assertNotIn('divine_grandmaster',out['targets'])
        self.assertNotIn('birthdays',out)
        for row in out['players'].values():
            self.assertTrue(all(type(v)==int and v>=0 for v in row.values()))
        self.assertEqual(longest([2020,2021,2023,2024,2025]),3)
    def test_verified_eligible_game_coverage(self):
        rd=lambda p:json.loads((ROOT/p).read_text())
        board=rd('legends.json')
        from game_eligibility import allowed_game_ids
        eligible=allowed_game_ids(r['game_id'] for r in board['champions'])
        self.assertTrue(eligible)
        args=[rd('secret-score-evidence.json'),rd('player-birthdays.json'),rd('arcade-olympics-history.json'),board,datetime.now(timezone.utc)]
        rows=[{'id':str(i+1),'name':'DON','game':game,'score':1} for i,game in enumerate(sorted(eligible))]
        self.assertNotIn('divine_grandmaster',build(*args,rows[:-1])['targets'])
        out=build(*args,rows)
        self.assertEqual(out['targets']['divine_grandmaster'],len(eligible))
        self.assertEqual(out['players']['DON']['divine_grandmaster'],len(eligible))
if __name__=='__main__':unittest.main()
