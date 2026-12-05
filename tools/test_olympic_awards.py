import unittest,json
from pathlib import Path
from olympic_awards import activate
class OlympicTests(unittest.TestCase):
    def test_archive_and_idempotence(self):
        history=json.loads((Path(__file__).resolve().parents[1]/'arcade-olympics-history.json').read_text())
        ledger={'schema_version':1,'awards':[],'verified_plays':[]}
        added=activate(history,ledger)
        ids={a['id'] for a in added}
        self.assertEqual(len(ids),len(added))
        self.assertEqual(sum(a['type'] in ('olympic_champion','olympic_silver','olympic_bronze') for a in added),36)
        self.assertEqual(sum(a['type']=='arcade_olympics_participation' for a in added),103)
        self.assertIn('olympic_silent_assassin:SPC',ids)
        self.assertIn('olympic_redemption:KAK',ids)
        self.assertIn('olympic_untouchable:DON',ids)
        self.assertNotIn('olympic_clean_sweep:DON',ids)
        self.assertFalse(any(a['player'].startswith('historical:') for a in added))
        self.assertTrue(all(a['historical_backfill'] and 'verified_at' not in a for a in added))
        self.assertEqual(activate(history,ledger),[])
if __name__=='__main__':unittest.main()
