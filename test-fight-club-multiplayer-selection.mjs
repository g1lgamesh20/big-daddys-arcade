import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
import {enabledMultiplayerPool,pickMultiplayer,buildMultiplayerRecord,multiplayerFormats,officialMultiplayerRoll} from './supabase/functions/fight-club-event/multiplayer-selection.mjs';
const raw=JSON.parse(readFileSync('fight-club-multiplayer-catalog.json','utf8'));
assert.deepEqual(enabledMultiplayerPool(raw,4),[]);
const released=structuredClone(raw);
released.state='release';released.production_enabled=true;
for(const g of released.games)for(const p of g.profiles)if(p.readiness==='dry_run')p.production_enabled=true;
const first=()=>0;
for(let n=2;n<=15;n++){
 const pool=enabledMultiplayerPool(released,n);
 for(const format of multiplayerFormats(pool)){
  const item=pickMultiplayer(pool,first,{format});
  const players=Array.from({length:n},(_,i)=>'P'+(i+1));
  const record=buildMultiplayerRecord(item,players,x=>x);
  assert.equal(record.event_id,format);
  assert.deepEqual(record.participants,players);
  assert(record.multiplayer.qualification);
  assert(record.multiplayer.simultaneous_players<=4);
  assert.equal(record.status,'open');
  assert(!('score' in record));
 }
}
assert.equal(officialMultiplayerRoll(enabledMultiplayerPool(released,4),undefined,first),false);
assert.equal(officialMultiplayerRoll(enabledMultiplayerPool(released,4),'101',first),false);
assert.equal(officialMultiplayerRoll(enabledMultiplayerPool(released,4),'50',first),true);
assert.equal(officialMultiplayerRoll(enabledMultiplayerPool(released,4),'50',()=>99),false);
const pool=enabledMultiplayerPool(released,4),one=pickMultiplayer(pool,first,{format:'multiplayer_frenzy'});
assert.notEqual(pickMultiplayer(pool,first,{format:'multiplayer_frenzy',previous:{games:[{id:one.game.id}]},requireNewGame:true}).game.id,one.game.id);
assert.equal(pickMultiplayer([one],first,{format:'multiplayer_frenzy',previous:{games:[{id:one.game.id}]},requireNewGame:true}),null);
assert.throws(()=>buildMultiplayerRecord(one,['A','B'],x=>x));
console.log('PASS pure multiplayer selection: all attendance counts, disabled catalog, official weighting, replay and records');

// Execute the actual edge handler with mocked Deno, Supabase and static feeds; no network.
const tmp=mkdtempSync(join(tmpdir(),'fight-club-edge-test-'));
let handler,env={},row=null,prior=[],user,admin=true,catalog=raw,catalogReads=0;
const origin='https://g1lgamesh20.github.io';
const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const d=new Date(dateParts.year+'-'+dateParts.month+'-'+dateParts.day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+3)%7);const week=d.toISOString().slice(0,10);
const players=['DON','SPC','VJG','MAB'];
const legacyPools=JSON.parse(readFileSync('fight-club-game-pools.json','utf8'));
function reset(){row=null;prior=[];catalog=raw;catalogReads=0;admin=true;user={id:'operator',is_anonymous:false,app_metadata:{providers:['github']}};env={SUPABASE_URL:'fake',SUPABASE_SERVICE_ROLE_KEY:'fake',PLAYER_PASS_OPERATOR_USER_ID:'operator'};}
class Query{
 constructor(){this.kind='read';this.filters={};this.history=false;}
 select(){return this;} eq(k,v){this.filters[k]=v;return this;} lt(){this.history=true;return this;} order(){return this;} limit(){return this;}
 insert(v){this.kind='insert';this.value=v;return this;} update(v){this.kind='update';this.value=v;return this;}
 async maybeSingle(){return this.run(true);} async single(){return this.run(true);}
 then(resolve,reject){return Promise.resolve(this.run(false)).then(resolve,reject);}
 run(single){
  if(this.history)return {data:prior,error:null};
  if(this.kind==='insert'){if(row)return {data:null,error:{}};row={...this.value,revision:1};return {data:structuredClone(row),error:null};}
  if(this.kind==='update'){if(!row||row.revision!==this.filters.revision)return {data:null,error:{}};row={...row,...this.value};return {data:structuredClone(row),error:null};}
  return {data:single?structuredClone(row):row?[structuredClone(row)]:[],error:null};
 }
}
globalThis.__testCreateClient=()=>({auth:{getUser:async()=>({data:{user},error:null})},rpc:async()=>({data:admin,error:null}),from:()=>new Query()});
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{handler=fn;}};
const realFetch=globalThis.fetch;
globalThis.fetch=async input=>{
 const path=new URL(String(input)).pathname.split('/').at(-1);
 let data;
 if(path==='thursday-challenge.json')data={week,status:'frozen',event:'fight_club'};
 else if(path==='legends.json')data={standings:players.map(player=>({player}))};
 else if(path==='fight-club-game-pools.json')data=legacyPools;
 else if(path==='fight-club-multiplayer-catalog.json'){catalogReads++;data=catalog;}
 else throw Error('unexpected fetch '+path);
 return new Response(JSON.stringify(data),{status:200});
};
const post=async(action,extra={})=>{
 const r=await handler(new Request('https://fake.test',{method:'POST',headers:{origin,authorization:'Bearer fake','content-type':'application/json'},body:JSON.stringify({action,week,revision:row?.revision??0,...extra})}));
 return {status:r.status,...await r.json()};
};
try{
 const base='supabase/functions/fight-club-event';
 cpSync(base+'/multiplayer-catalog.mjs',join(tmp,'multiplayer-catalog.mjs'));
 cpSync(base+'/multiplayer-selection.mjs',join(tmp,'multiplayer-selection.mjs'));
 const source=readFileSync(base+'/index.ts','utf8').replace('import {createClient} from "npm:@supabase/supabase-js@2";','const createClient=globalThis.__testCreateClient;');
 writeFileSync(join(tmp,'index.mjs'),stripTypeScriptTypes(source));
 await import(pathToFileURL(join(tmp,'index.mjs')));
 reset();
 let result=await post('begin',{players});
 assert.equal(result.status,200);assert(['tag_team','mortal_kombat'].includes(row.record.event_id));assert.equal(catalogReads,0);
 const oldWin=row.record.teams.length?row.record.teams[0].id:players[0];
 assert.equal((await post('finish',{winner:oldWin})).status,200);
 const official=structuredClone(row.record);
 assert.equal((await post('eligible',{attendance:4})).choices.some(x=>x.id==='multiplayer_frenzy'),false);
 assert.equal((await post('replay',{players,mode:'choose',event_id:'multiplayer_frenzy'})).status,400);
 assert.equal(catalogReads,0);
 // Bonus-only gate and deliberate release fixture.
 env.FIGHT_CLUB_MM_BONUS='true';catalog=released;
 const eligible=await post('eligible',{attendance:4});
 assert(eligible.choices.some(x=>x.id==='multiplayer_frenzy'));
 result=await post('replay',{players,mode:'choose',event_id:'head_to_head'});
 assert.equal(result.status,200);assert.equal(row.record.bonus_rounds[0].event_id,'head_to_head');
 const bonus=row.record.bonus_rounds[0];
 const winner=bonus.teams.length?bonus.teams[0].id:players[0];
 assert.equal((await post('bonus_finish',{winner})).status,200);
 assert.deepEqual(row.record.winners,official.winners);
 assert.equal((await post('bonus_correct',{winner:'not-a-winner'})).status,400);
 assert.equal((await post('end_night')).status,200);
 assert.equal((await post('replay',{players,mode:'random'})).status,409);
 // Official gate is separate, and catalog must be released as well.
 reset();env.FIGHT_CLUB_MM_OFFICIAL='true';env.FIGHT_CLUB_MM_OFFICIAL_PERCENT='100';
 assert.equal((await post('begin',{players})).status,200);assert(!row.record.multiplayer);
 reset();env.FIGHT_CLUB_MM_OFFICIAL='true';env.FIGHT_CLUB_MM_OFFICIAL_PERCENT='100';catalog=released;
 assert.equal((await post('begin',{players})).status,200);assert(row.record.multiplayer);
 const chosen=row.record.teams.length?row.record.teams[0].id:players[0];
 assert.equal((await post('finish',{winner:chosen,revision:0})).status,409);
 assert.equal((await post('finish',{winner:chosen})).status,200);
 assert.equal((await post('correct',{winner:'not-a-winner'})).status,400);
 // Invalid catalog falls back to legacy; role validation stays authoritative.
 reset();env.FIGHT_CLUB_MM_OFFICIAL='true';env.FIGHT_CLUB_MM_OFFICIAL_PERCENT='100';catalog={bad:true};
 assert.equal((await post('begin',{players})).status,200);assert(!row.record.multiplayer);
 reset();user={id:'someone-else',app_metadata:{providers:['github']}};
 assert.equal((await post('begin',{players})).status,403);
 reset();admin=false;
 assert.equal((await post('begin',{players})).status,403);
 console.log('PASS mocked edge: legacy begin, bonus-only gate, release gate, official gate, eligibility, corrections, close-night, stale revisions, bad catalog and unauthorized writes');
}finally{globalThis.fetch=realFetch;delete globalThis.Deno;delete globalThis.__testCreateClient;rmSync(tmp,{recursive:true,force:true});}
