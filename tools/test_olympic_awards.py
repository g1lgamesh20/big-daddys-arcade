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
    def test_eternal_is_rolling_fifteen_and_preserves_old_awards(self):
        def history(years):
            return {'schema_version':1,'events':[{'year':y,'date':f'{y}-04-01','participants':[{'player':'NEW','place':1,'ranks':[1]*5}]} for y in years]}
        ledger={'schema_version':1,'awards':[]}
        activate(history(range(2027,2041)),ledger)
        self.assertNotIn('olympic_eternal:NEW',{a['id'] for a in ledger['awards']})
        activate(history(range(2027,2042)),ledger)
        self.assertIn('olympic_eternal:NEW',{a['id'] for a in ledger['awards']})
        broken={'schema_version':1,'awards':[]}
        activate(history([y for y in range(2027,2043) if y!=2034]),broken)
        self.assertNotIn('olympic_eternal:NEW',{a['id'] for a in broken['awards']})
        old={'id':'olympic_eternal:NEW','type':'olympic_eternal','player':'NEW','date':'2026-04-02'}
        grandfathered={'schema_version':1,'awards':[old.copy()]}
        activate(history(range(2027,2042)),grandfathered)
        self.assertIn(old,grandfathered['awards'])
        self.assertEqual(sum(a['id']==old['id'] for a in grandfathered['awards']),1)
if __name__=='__main__':unittest.main()
