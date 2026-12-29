#!/usr/bin/env python3
"""Bounded iScored read retries; never changes headers, identity or endpoint."""
import json
import os
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

# Do not immediately retry explicit authentication or permission denials (401/403).
RETRY_HTTP = {408, 429, 500, 502, 503, 504}
DELAYS = (2, 5)

def read_scores(request, *, opener=None, sleeper=None):
    opener = opener or urlopen
    sleeper = sleeper or time.sleep
    for attempt in range(len(DELAYS)+1):
        try:
            with opener(request, timeout=25) as response:
                if getattr(response, 'status', 200) != 200:
                    raise RuntimeError('iScored returned HTTP '+str(response.status))
                # Never retry invalid payloads; do not publish partial scores.
                payload = json.load(response)
            return validate_scores(payload)
        except HTTPError as err:
            if err.code not in RETRY_HTTP or attempt == len(DELAYS):
                print(f'iScored read failed HTTP {err.code} (attempt {attempt+1}/{len(DELAYS)+1}); preserving current feed; no immediate retry')
                raise
            print(f'iScored temporarily rejected read HTTP {err.code}; retry {attempt+2}/{len(DELAYS)+1} after {DELAYS[attempt]} seconds')
        except (URLError, TimeoutError) as err:
            if attempt == len(DELAYS):
                print(f'iScored network read failed after {attempt+1} attempts; preserving current feed')
                raise
            print(f'iScored network read error ({type(err).__name__}); retry {attempt+2}/{len(DELAYS)+1} after {DELAYS[attempt]} seconds')
        sleeper(DELAYS[attempt])
    raise RuntimeError('Retry loop unexpectedly exhausted')

def validate_scores(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get('scores'), list):
        raise ValueError('Unexpected iScored response: missing scores array')
    return payload

def write_score_snapshot(path, payload):
    """Write a validated, runner-private snapshot atomically, never to Git."""
    validate_scores(payload)
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=target.parent,
                                         prefix='.approved-scores-', delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(payload, stream)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)

def read_scores_or_snapshot(request, *, opener=None, sleeper=None):
    """Once a job requests a snapshot, all consumers must use exactly that evidence."""
    path = os.environ.get('ARCADE_APPROVED_SCORE_SNAPSHOT')
    if path:
        target = Path(path)
        if not target.is_file():
            raise RuntimeError('Approved score snapshot missing; refusing a second live read')
        return validate_scores(json.loads(target.read_text(encoding='utf-8')))
    return read_scores(request, opener=opener, sleeper=sleeper)

def capture_score_snapshot(request, path, *, opener=None, sleeper=None):
    """One fresh acquisition per job; an access-denied response leaves no usable snapshot."""
    target = Path(path)
    target.unlink(missing_ok=True)
    payload = read_scores(request, opener=opener, sleeper=sleeper)
    write_score_snapshot(target, payload)
    return payload
