const assert=require('node:assert/strict');
const {validate,standings,placementAverages}=require('../olympic-hall-of-fame.js');
const archive=require('../arcade-olympics-history.json');
const events=validate(archive), rows=standings(events);
assert.equal(events[0].year,2026);assert.equal(events.at(-1).year,2015);
assert.equal(events.length,12);assert.equal(rows.reduce((n,p)=>n+p.podiums,0),36);
assert.deepEqual(rows[0],{player:'DON',gold:8,silver:2,bronze:2,appearances:12,wins:18,podiums:12});
assert.deepEqual(rows[1],{player:'SPC',gold:4,silver:5,bronze:2,appearances:12,wins:15,podiums:11});
assert.equal(rows.find(p=>p.player==='KAK').bronze,2);
assert.equal(rows.reduce((n,p)=>n+p.wins,0),60);
assert.throws(()=>validate({schema_version:1,events:[events[0],events[0]]}));
const expected={DON:[99,12],SPC:[93,12],RDG:[54,9],GPS:[35,8],FO:[34,7],MAB:[48,10],DAY:[24,7],VJG:[59,12],KAK:[38,10],POD:[12,5],BOB:[4,2],'historical:jon':[3,1],BGR:[43,9],'historical:todd':[1,1]};
const averages=placementAverages(events);
assert.equal(averages.length,Object.keys(expected).length);
for(const p of averages){const [points,appearances]=expected[p.player];assert.equal(p.points,points);assert.equal(p.appearances,appearances);assert.equal(p.average,points/appearances);}
assert.equal(averages[0].player,'DON');
assert.deepEqual(placementAverages([{participants:[{player:'DON',place:1},{player:'SPC',place:2},{player:'FO',place:3}]}]).map(x=>x.average),[3,2,1]);
console.log('Olympic Hall of Fame historical totals and archive validation passed.');
