import assert from 'node:assert/strict';
import {eligibleInvites,deadlineOf,remainingText,snoozeUntil,duelUrl,getSnooze,setSnooze,clearSnooze} from '../duel-reminder-core.js';
const now=Date.parse('2026-12-05T10:00:00Z'),id='11111111-1111-1111-1111-111111111111',row={id,status:'pending',challenger_name:'VJG',game_name:'Zookeeper',accept_deadline:'2026-12-06T10:00:00Z',score_deadline:'2026-12-11T05:00:00Z'};
assert.equal(eligibleInvites([row],now).length,1);assert.equal(remainingText(deadlineOf(row),now),'YOU HAVE 24H 0M 00S TO RESPOND');
assert.equal(snoozeUntil(now+86400000,now),now+3600000);assert.equal(snoozeUntil(now+1200000,now),now+900000);assert.equal(snoozeUntil(now+120000,now),now+60000);
assert.equal(eligibleInvites([{...row,status:'accepted'}],now).length,0);assert.equal(eligibleInvites([row],Date.parse(row.accept_deadline)).length,0);
assert.equal(duelUrl(id),'./duel.html?challenge='+id);assert.equal(duelUrl('invalid'),'./duel.html');
const map=new Map(),s={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};setSnooze(id,now+100,s);assert.equal(getSnooze(id,s),now+100);clearSnooze(id,s);assert.equal(getSnooze(id,s),0);
console.log('Countdown, expiry, snooze, route, and pending-only tests passed.');
