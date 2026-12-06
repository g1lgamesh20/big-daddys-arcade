import assert from 'node:assert/strict';
import {summarizeReadiness} from '../operator-readiness.js';
const now=Date.parse('2026-12-06T03:00:00Z');
const rows=summarizeReadiness({health:{last_success_at:'2026-12-06T02:52:00Z',last_scheduled_success_at:'2026-12-05T23:28:00Z'},daily:{days:[{date:'2026-12-05',game:'Frogs and Flies'}]},weekly:{game:'NIBBLER',status:'final'},monthly:{month:'2026-12',status:'provisional'},ledger:{awards:[{id:'a'},{id:'a'}]},server:{jobs:[],duels:[],active_subscriptions:4,personal_push:{sent:2},invite_delivery:{claimed_unconfirmed:3}}},now);
const row=t=>rows.find(x=>x.title===t);
assert.equal(row('Daily challenge').level,'ok');assert.equal(row('Scheduled score refresh').level,'warning');assert.equal(row('Monthly challenge').level,'warning');assert.equal(row('Verified achievement ledger').level,'warning');assert.equal(row('Private Duel invitations').level,'warning');assert.equal(row('Open Duels').level,'ok');assert.equal(summarizeReadiness({},now).find(x=>x.title==='Private operator checks').level,'unknown');console.log('PASS: Eastern date, stale schedule, provisional month, duplicate awards, unconfirmed push and missing authorization');
