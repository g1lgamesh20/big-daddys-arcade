import json,tempfile,unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch
from zoneinfo import ZoneInfo
import send_thursday_notification as thu
import send_friday_champion_notification as fri
NY=ZoneInfo('America/New_York')
def at(day,hour):return datetime(2027,1,day,hour,tzinfo=NY)
class NotificationTests(unittest.TestCase):
 def test_windows_and_dedup(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp);feed=root/'feed.json';state=root/'state.json';calls=[]
   def send(payload):calls.append(payload);return {'id':'accepted'}
   feed.write_text(json.dumps({'week':'2027-01-07','game':'Frogger','status':'live'}))
   with patch.multiple(thu,DATA=feed,STATE=state):
    thu.main(at(7,8),send);self.assertEqual(calls,[])
    thu.main(at(7,11),send);thu.main(at(7,18),send);self.assertEqual(len(calls),1)
    self.assertIn('Frogger',calls[0]['contents']['en'])
    self.assertIn('idempotency_key',calls[0])
   state.unlink();feed.write_text(json.dumps({'week':'2027-01-07','game':None,'status':'frozen','event':'fight_club'}))
   with patch.multiple(thu,DATA=feed,STATE=state):
    thu.main(at(7,13),send);self.assertIn('FIGHT CLUB',calls[-1]['headings']['en'])
   state.unlink()
   record={'status':'completed','winners':['DON','SPC'],'event_name':'Mystery Tag Team','games':[{'name':'Frogger'}]}
   loader=lambda:{'ok':True,'events':[{'week':'2027-01-07','record':record}]}
   with patch.multiple(fri,FEED=feed,STATE=state):
    self.assertEqual(fri.run(at(8,8),send,loader),'outside_window')
    self.assertEqual(fri.run(at(8,9),send,lambda:{'ok':True,'events':[]}),'not_final')
    self.assertEqual(fri.run(at(8,10),send,loader),'sent')
    self.assertIn('DON, SPC',calls[-1]['contents']['en'])
    self.assertEqual(fri.run(at(9,10),send,loader),'already_sent')
    state.unlink()
    self.assertEqual(fri.run(at(9,10),send,loader),'sent')
    state.unlink()
    feed.write_text(json.dumps({'week':'2027-01-07','game':'Frogger','status':'final','winner':{'player':'DON','score':1234}}))
    self.assertEqual(fri.run(at(8,9),send),'sent')
    self.assertIn('1,234',calls[-1]['contents']['en'])
 def test_multiplayer_official_only(self):
  formats=[
   ('Co-Op','Mario Bros.',{},['DON','SPC']),
   ('Frenemies','Wizard of Wor',{},['DON']),
   ('Head-to-Head','Pong Doubles',{'variant':'2 vs. 2'},['DON','SPC']),
   ('Themed Battles','Rampage',{'theme':'Monster Bash'},['DON','SPC']),
   ('Multiplayer Frenzy','Warlords',{'variant':'Four-Way Frenzy'},['DON'])]
  for name,game,meta,winners in formats:
   with self.subTest(format=name),tempfile.TemporaryDirectory() as temp:
    feed=Path(temp)/'feed.json';state=Path(temp)/'state.json';calls=[]
    feed.write_text(json.dumps({'week':'2027-01-07','status':'frozen','event':'fight_club','game':None}))
    def send(payload):calls.append(payload);return {'id':'accepted'}
    opening={'status':'open','event_name':name,'games':[{'name':game}],'multiplayer':meta,'winners':winners,'bonus_rounds':[{'status':'completed','event_name':'Bonus','winners':['BONUS_ONLY'],'games':[{'name':'BONUS_GAME'}]}]}
    loader=lambda:{'ok':True,'events':[{'week':'2027-01-07','record':opening}]}
    with patch.multiple(fri,FEED=feed,STATE=state):
     self.assertEqual(fri.run(at(8,9),send,loader),'not_final');self.assertEqual(calls,[])
     opening['status']='completed'
     self.assertEqual(fri.run(at(8,9),send,loader),'sent')
     body=calls[0]['contents']['en']
     self.assertIn(', '.join(winners),body);self.assertIn(name,body);self.assertIn(game,body)
     if meta:self.assertIn(next(iter(meta.values())),body)
     self.assertNotIn('BONUS_ONLY',body);self.assertNotIn('BONUS_GAME',body)
     self.assertTrue(calls[0]['url'].endswith('#thursday?mode=results&date=2027-01-07'))
     opening['winners']=['CORRECTED']
     self.assertEqual(fri.run(at(8,10),send,loader),'already_sent');self.assertEqual(len(calls),1)
if __name__=='__main__':unittest.main()
