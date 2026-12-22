const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
global.crypto=webcrypto;
const {events,easter,select}=require('../seasonal-featured-events.js');
const catalog=require('../monthly-game-catalog.json');
const pool=require('../monthly-game-pool.json');
const tags=require('../iscored-game-tags.json');
(async()=>{
 assert.deepEqual(events(new Date('2026-04-01T13:00:00Z')),[]);
 assert.deepEqual(events(new Date('2027-04-01T12:59:59Z')),[]);
 assert.deepEqual(events(new Date('2027-04-01T13:00:00Z')),['april-fools']);
 assert.deepEqual(events(new Date('2027-04-02T13:00:00Z')),['reveal']);
 assert.deepEqual(events(new Date('2027-04-03T13:00:00Z')),[]);
 assert.deepEqual(events(new Date('2029-04-01T13:00:00Z')),['april-fools','easter']);
 assert.deepEqual(easter(2027),[3,28]);assert.deepEqual(easter(2029),[4,1]);
 for(let y=2027;y<2037;y++){
  const clown=await select('april-fools',y,catalog,pool,tags), egg=await select('easter',y,catalog,pool,tags);
  assert.notEqual(clown[0],egg[0]);
  assert(!pool.excluded_game_ids.includes(clown[0]));assert(!pool.excluded_game_ids.includes(egg[0]));
  const altered={...catalog,games:{...catalog.games}};delete altered.games[clown[0]];
  await assert.rejects(()=>select('april-fools',y,altered,pool),/unavailable/);
 }
 console.log('Seasonal calendar, independent selections and unavailable game safeguards passed.');
})().catch(err=>{console.error(err);process.exit(1)});
