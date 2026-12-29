#!/usr/bin/env python3
"""Offline snapshot and workflow contract regressions; never contact iScored."""
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from iscored_fetch_retry import capture_score_snapshot, read_scores_or_snapshot

ROOT=Path(__file__).resolve().parents[1]
PAYLOAD={'scores':[{'id':'test-score','score':42}]}
class Response(io.BytesIO):
    status=200
    def __init__(self):
        super().__init__(json.dumps(PAYLOAD).encode())

class TestSnapshot(unittest.TestCase):
    def test_single_network_read_shared_by_all_consumers(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'approved.json'
            calls=[]
            def opener(request, timeout):
                calls.append(request)
                return Response()
            with patch.dict(os.environ, {'ARCADE_APPROVED_SCORE_SNAPSHOT':str(target)}):
                self.assertEqual(capture_score_snapshot('authorized request',target,opener=opener),PAYLOAD)
                for stage in ('candidates','legacy preview','baselines','participation','champions'):
                    self.assertEqual(read_scores_or_snapshot(stage,opener=opener),PAYLOAD)
            self.assertEqual(calls,['authorized request'])
            if os.name=='posix':
                self.assertEqual(target.stat().st_mode & 0o777,0o600)
    def test_denied_fetch_removes_stale_snapshot_never_retries_or_publishes(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'approved.json'
            target.write_text(json.dumps(PAYLOAD))
            calls=[]
            def denied(req, timeout):
                calls.append(req)
                raise HTTPError('https://www.iScored.info/api/test',403,'Forbidden',{},None)
            with patch.dict(os.environ,{'ARCADE_APPROVED_SCORE_SNAPSHOT':str(target)}):
                with self.assertRaises(HTTPError):
                    capture_score_snapshot('authorized request',target,opener=denied,sleeper=lambda _:None)
                self.assertFalse(target.exists())
                with self.assertRaisesRegex(RuntimeError,'snapshot missing'):
                    read_scores_or_snapshot('must not read',opener=denied)
            self.assertEqual(calls,['authorized request'])
    def test_invalid_snapshot_never_falls_back_to_live(self):
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'approved.json'
            target.write_text('{"scores":null}')
            with patch.dict(os.environ,{'ARCADE_APPROVED_SCORE_SNAPSHOT':str(target)}):
                with self.assertRaises(ValueError):
                    read_scores_or_snapshot('do not retry',opener=lambda *_:self.fail('unexpected network'))
    def test_manual_run_still_uses_actual_authorized_feed(self):
        with patch.dict(os.environ,{'ARCADE_APPROVED_SCORE_SNAPSHOT':''}):
            self.assertEqual(read_scores_or_snapshot('manual',opener=lambda *a,**kw:Response()),PAYLOAD)
    def test_schedule_contract(self):
        auto=(ROOT/'.github/workflows/auto-challenge-awards.yml').read_text()
        capture=(ROOT/'.github/workflows/challenge-award-candidates.yml').read_text()
        primary=(ROOT/'.github/workflows/update-legends.yml').read_text()
        self.assertIn("cron: '52 */2 * * *'",auto)
        self.assertIn("cron: '13,43 * * * *'",primary)
        self.assertNotIn('  schedule:',capture)
        self.assertIn('  workflow_dispatch:',capture)
        self.assertLess(auto.index('python tools/capture_approved_score_snapshot.py'),auto.index('python tools/challenge_award_candidates.py'))
        self.assertLess(auto.index('python tools/challenge_award_candidates.py'),auto.index('python tools/auto_verified_challenge_awards.py'))
        self.assertIn('git add challenge-award-candidates.json',auto)
        self.assertNotIn('git add /tmp/',auto)
        self.assertIn('group: arcade-verified-trophy-issuance',capture)

if __name__=='__main__':
    unittest.main()
