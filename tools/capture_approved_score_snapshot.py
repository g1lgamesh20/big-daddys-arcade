#!/usr/bin/env python3
"""Acquire one approved iScored feed for an isolated automatic-awards job."""
import os
from urllib.request import Request
from iscored_fetch_retry import capture_score_snapshot
from thursday_challenge import URL

def main():
    path = os.environ.get('ARCADE_APPROVED_SCORE_SNAPSHOT')
    if not path:
        raise RuntimeError('Runner-private ARCADE_APPROVED_SCORE_SNAPSHOT is required')
    request = Request(URL, headers={'Accept':'application/json','User-Agent':'BigDaddysArcadeThursdayChallenge/1.0'})
    payload = capture_score_snapshot(request, path)
    print('Fresh approved-score snapshot captured for all award evaluators:', len(payload['scores']), 'rows')

if __name__ == '__main__':
    main()
