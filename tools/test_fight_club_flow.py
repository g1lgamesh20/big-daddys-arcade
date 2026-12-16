import unittest,random
from fight_club import begin,finish,winner_options,PREFERRED,ALTERNATIVE
class Flow(unittest.TestCase):
 def test_all_counts(self):
  pools={e:[{'id':str(i),'name':str(i)} for i in range(4)] for e in set(PREFERRED.values())|set(ALTERNATIVE.values())}
  for n in range(2,16):
   players=[str(i) for i in range(n)]
   for seed in range(20):
    r={};begin(r,players,{},random.Random(seed),set(players),pools)
    self.assertEqual(set(r['order']),set(players))
    if r['teams']:self.assertEqual(sorted(p for t in r['teams'] for p in t['players']),sorted(players))
    winner=next(iter(winner_options(r)));finish(r,winner);finish(r,winner)
    self.assertEqual(r['status'],'completed')
    with self.assertRaises(ValueError):finish(r,'invalid')
    with self.assertRaises(ValueError):begin(r,players[:-1],{},allowed=set(players),pools=pools)
import json,tempfile
from datetime import datetime
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo
import thursday_challenge as challenge
import send_thursday_notification as thu

class OpeningDay(unittest.TestCase):
 def test_forced_debut_publishes_valid_json_and_announcement(self):
  now=datetime(2026,12,17,9,tzinfo=ZoneInfo('America/New_York'))
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);out=root/'feed.json';state=root/'state.json';notice=root/'notice.json'
   cfg={'enabled':True,'blackout_dates':[],'force_date':'2026-12-17'}
   with patch.multiple(challenge,OUT=out,STATE=state,WINNERS=root/'winners.json'), patch.object(challenge,'config',return_value=cfg), patch.object(challenge,'fetch',side_effect=AssertionError('No network')):
    result=challenge.build(now,[])
    self.assertEqual(json.loads(out.read_text()),result)
    saved=json.loads(state.read_text())
    self.assertEqual(saved['weeks']['2026-12-17']['status'],'frozen')
    self.assertEqual(result['event'],'fight_club')
    self.assertIsNone(result['fight_club']['event_id'])
    self.assertEqual(challenge.build(now,[])['fight_club'],result['fight_club'])
    self.assertEqual(json.loads(state.read_text()),saved)
   calls=[]
   def send(payload):calls.append(payload);return {'id':'offline-test'}
   with patch.multiple(thu,DATA=out,STATE=notice):
    thu.main(now,send);thu.main(now,send)
   self.assertEqual(len(calls),1)
   self.assertIn('FIGHT CLUB IS OPEN',calls[0]['headings']['en'])

if __name__=='__main__':unittest.main()
