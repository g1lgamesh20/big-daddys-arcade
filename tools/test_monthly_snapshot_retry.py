#!/usr/bin/env python3
"""Offline behavioral tests for monthly snapshot capture and safe retries."""
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo
import monthly_results_candidate as m

class SnapshotRetryTests(unittest.TestCase):
    def run_capture(self, root, now, feed):
        with patch.object(m,'ROOT',root), patch.object(m,'datetime') as clock, patch.object(m,'get_scores',side_effect=feed):
            clock.now.return_value=now
            clock.fromordinal.side_effect=datetime.fromordinal
            m.main()

    def setup_archive(self, root):
        (root/'published-monthly-challenge-history.json').write_text(
            json.dumps({'months':{'2026-12':{'game_id':'70346'}}}),encoding='utf-8')

    def test_first_launch_day_skips_nonexistent_november(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.run_capture(root,datetime(2026,12,1,12,5,tzinfo=ZoneInfo('America/New_York')),
                             lambda: self.fail('No iScored request for nonexistent November challenge'))
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_late_run_on_second_does_not_capture_wrong_month(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            self.run_capture(root,datetime(2027,1,2,12,5,tzinfo=ZoneInfo('America/New_York')),
                             lambda: self.fail('No feed request after first Eastern day'))
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_pre_noon_skips_feed_and_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            self.run_capture(root,datetime(2027,1,1,11,59,tzinfo=ZoneInfo('America/New_York')),
                             lambda: self.fail('No feed request before noon'))
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_first_snapshot_immutable_on_retry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            now=datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York'))
            rows=[{'id':'a','game':'70346','name':'DON','score':900,'date':'2026-12-20 10:00:00'}]
            self.run_capture(root,now,lambda:rows)
            path=root/'monthly-candidate-snapshots'/'2026-12.json'
            original=path.read_bytes()
            self.assertEqual(json.loads(original)['status'],'candidate_not_verified')
            self.run_capture(root,now,lambda: self.fail('No feed request on retry'))
            self.assertEqual(path.read_bytes(),original)

    def test_empty_feed_does_not_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            with self.assertRaisesRegex(ValueError,'Empty iScored feed'):
                self.run_capture(root,datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York')),lambda:[])
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_missing_selected_game_does_not_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            with self.assertRaisesRegex(ValueError,'No selected-game rows'):
                self.run_capture(root,datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York')),
                                 lambda:[{'game':'other','id':'x'}])
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_feed_error_does_not_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            def fail():
                raise TimeoutError('iScored temporarily unavailable')
            with self.assertRaises(TimeoutError):
                self.run_capture(root,datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York')),fail)
            self.assertFalse((root/'monthly-candidate-snapshots').exists())

    def test_concurrent_creation_does_not_overwrite_first_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            now=datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York'))
            target=root/'monthly-candidate-snapshots'/'2026-12.json'
            original_open=Path.open
            def competing_open(path, mode='r', *args, **kwargs):
                if path == target and mode == 'x':
                    target.write_text('FIRST SNAPSHOT',encoding='utf-8')
                    raise FileExistsError(str(target))
                return original_open(path,mode,*args,**kwargs)
            rows=[{'id':'a','game':'70346','name':'DON','score':900,'date':'2026-12-20 10:00:00'}]
            with patch.object(Path,'open',competing_open):
                self.run_capture(root,now,lambda:rows)
            self.assertEqual(target.read_text(encoding='utf-8'),'FIRST SNAPSHOT')

    def test_conflicting_game_identity_refused_without_feed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.setup_archive(root)
            folder=root/'monthly-candidate-snapshots'
            folder.mkdir()
            (folder/'2026-12.json').write_text(json.dumps({'month':'2026-12','game_id':'WRONG'}))
            with self.assertRaisesRegex(ValueError,'conflicting game identity'):
                self.run_capture(root,datetime(2027,1,1,12,5,tzinfo=ZoneInfo('America/New_York')),
                                 lambda: self.fail('No feed request on conflict'))

if __name__=='__main__':
    unittest.main()
