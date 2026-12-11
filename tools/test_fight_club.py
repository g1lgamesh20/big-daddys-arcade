import unittest
from datetime import date
from fight_club import decide,reveal,probability,PREFERRED,ALTERNATIVE
class FightClubTests(unittest.TestCase):
 def test_probability(self):
  self.assertEqual([probability(n) for n in [7,8,13,18,22,26]],[0,.05,.10,.20,.35,1])
 def test_force_and_persist(self):
  state={'weeks':{}}
  day=date(2027,1,7);cfg={'enabled':True,'force_date':day.isoformat()}
  self.assertFalse(decide(date(2026,12,31),state,cfg))
  self.assertTrue(decide(day,state,cfg))
  self.assertTrue(decide(day,state,{'enabled':False}))
  record=state['fight_club_history'][day.isoformat()]
  reveal(record,8,state['fight_club_history'])
  self.assertIn(record['event_id'],[PREFERRED[8],ALTERNATIVE[8]])
  self.assertEqual(reveal(record,6,state['fight_club_history'])['attendance'],8)
 def test_blackout_and_cap(self):
  day=date(2027,12,9);cfg={'enabled':True,'force_date':day.isoformat(),'blackout_dates':[day.isoformat()]}
  self.assertFalse(decide(day,{'weeks':{}},cfg))
  cfg['blackout_dates']=[]
  self.assertFalse(decide(day,{'weeks':{},'fight_club_history':{d:{} for d in ['2027-01-07','2027-04-08','2027-07-08','2027-10-07']}},cfg))
 def test_official_2026_launch(self):
  cfg={'enabled':True,'force_date':'2026-12-17'}
  state={'weeks':{}}
  self.assertFalse(decide(date(2026,12,10),state,cfg))
  self.assertTrue(decide(date(2026,12,17),state,cfg))
  self.assertTrue(decide(date(2026,12,17),state,cfg))
  self.assertFalse(decide(date(2026,12,24),state,cfg))
  self.assertFalse(decide(date(2026,12,31),state,cfg))
  self.assertFalse(decide(date(2027,2,25),state,cfg))
  self.assertFalse(decide(date(2026,12,17),{'weeks':{}},{**cfg,'enabled':False}))
 def test_pool(self):
  self.assertEqual(set(PREFERRED),set(range(2,16)))
  for n in PREFERRED:
   for event in [PREFERRED[n],ALTERNATIVE[n]]:
    self.assertNotIn(event,['flash_fight','gauntlet'])
    if event=='three_lives':self.assertIn(n,[6,9])
    if event=='tag_team':self.assertEqual(n%2,0)
if __name__=='__main__':unittest.main()
