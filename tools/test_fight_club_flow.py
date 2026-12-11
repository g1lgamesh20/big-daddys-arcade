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
if __name__=='__main__':unittest.main()
