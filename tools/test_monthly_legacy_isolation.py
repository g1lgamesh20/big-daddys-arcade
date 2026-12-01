#!/usr/bin/env python3
"""Legacy generous-grace processing must never create monthly records."""
import unittest
from datetime import datetime
from generous_approval_credits import process

class Isolation(unittest.TestCase):
    def test_legacy_monthly_records_blocked_even_when_enabled(self):
        ledger={'schema_version':1,'awards':[],'verified_plays':[]}
        archive={'schema_version':1,'months':{'2026-12':{
            'game_id':'70346','game':'CIRCUS CHARLIE',
            'starting_record':34240,'benchmark':25680}}}
        rows=[{'game':'70346','name':'DON','score':30000,
               'date':'2026-12-31T20:00:00-05:00','id':'sample'}]
        result,report,changed=process(rows,{'days':[]},{'days':[]},
            {'weeks':{}},{},ledger,
            datetime.fromisoformat('2027-01-02T15:00:00-05:00'),
            enabled=True,monthly_archive=archive)
        self.assertFalse(any(a.get('type','').startswith('gotm_') for a in result['awards']))
        self.assertFalse(any(p.get('kind')=='monthly' for p in result['verified_plays']))
        self.assertEqual(result,ledger)

if __name__=='__main__':
    unittest.main()
