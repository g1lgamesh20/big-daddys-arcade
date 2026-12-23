const assert=require('node:assert/strict');
const {themeFor,easter,labels,config,sprites}=require('../seasonal-effects.js');
const f=s=>themeFor(new Date(s));
for(const [date,expected] of [
 ['2026-12-18T04:59:59Z',null],['2026-12-18T05:00:00Z','christmas'],['2026-12-26T04:59:59Z','christmas'],['2026-12-26T05:00:00Z',null],
 ['2026-12-31T05:00:00Z','new_year'],['2027-01-02T04:59:59Z','new_year'],['2027-01-02T05:00:00Z',null],
 ['2027-02-14T12:00:00Z','valentines'],['2027-03-10T12:00:00Z','mar10'],['2027-03-17T12:00:00Z','st_patricks'],['2027-03-25T12:00:00Z','olympics'],['2027-03-28T12:00:00Z','easter'],['2027-04-01T12:00:00Z',null],['2027-05-04T12:00:00Z','may_fourth'],['2027-06-20T12:00:00Z','fathers'],['2027-07-04T03:59:59Z',null],['2027-07-04T04:00:00Z','independence'],['2027-08-13T12:00:00Z','friday_13'],['2027-09-08T12:00:00Z','star_trek'],['2027-09-12T12:00:00Z','video_games'],['2027-10-11T12:00:00Z','columbus'],['2027-10-31T12:00:00Z','halloween'],['2027-11-25T12:00:00Z','thanksgiving']
])assert.equal(f(date),expected,date);
assert.equal(easter(2028).toISOString().slice(0,10),'2028-04-16');
assert.deepEqual(Object.keys(labels),Object.keys(config));
for(const t of Object.values(config)) for(const s of t.items) assert.ok(sprites[s],s);
console.log('Seasonal calendar, Eastern boundaries, theme assets, April Fools exclusion passed.');
