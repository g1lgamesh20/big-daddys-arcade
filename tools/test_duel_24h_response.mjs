import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../duel-mode-policy.js',import.meta.url),'utf8');
const {duelSchedule}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
for(const issued of ['2026-12-07T20:00:00Z','2026-12-09T23:59:00Z','2026-12-10T20:00:00Z','2026-12-11T20:00:00Z','2027-03-13T20:00:00Z']){
 const r=duelSchedule(issued);assert(r.ok);assert.equal(Date.parse(r.deadlineExclusive)-Date.parse(r.acceptanceDeadlineExclusive),3600000);
 assert(Date.parse(r.deadlineExclusive)>Date.parse(r.acceptanceDeadlineExclusive));
}
const th=duelSchedule('2026-12-10T20:00:00Z');
assert.equal(th.targetThursday,'2026-12-17');assert.equal(th.deadlineExclusive,'2026-12-18T05:00:00.000Z');
console.log('PASS: Thursday 11 PM response and midnight score deadline');
