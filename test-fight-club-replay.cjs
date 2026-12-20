const assert=require('node:assert/strict'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const path=require('node:path');
const source=fs.readFileSync(process.env.FC_EDGE_SOURCE||path.join(__dirname,'supabase/functions/fight-club-event/index.ts'),'utf8');
const pools=JSON.parse(fs.readFileSync(path.join(__dirname,'fight-club-game-pools.json'),'utf8'));
const RealDate=Date;global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:['2026-12-17T23:00:00Z']));}static now(){return new RealDate('2026-12-17T23:00:00Z').valueOf()}};
const local=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const day=new Date(local.year+'-'+local.month+'-'+local.day+'T00:00:00Z');day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+3)%7);const week=day.toISOString().slice(0,10);
const players=['DON','SPC','FO','MAB','ABC','XYZ'];
let handler,row;
class Query{
 constructor(){this.kind='select';this.filters={};}
 select(){return this} order(){return this} limit(){return this} lt(){this.prior=true;return this} eq(k,v){this.filters[k]=v;return this}
 insert(v){this.kind='insert';this.value=v;return this} update(v){this.kind='update';this.value=v;return this}
 async run(){if(this.prior)return {data:[]};if(this.kind==='insert'){if(row)return {error:true};row={...this.value,revision:1};return {data:structuredClone(row)};}if(this.kind==='update'){if(!row||row.revision!==this.filters.revision)return {data:null};row={...row,...this.value};}return {data:row?structuredClone(row):null};}
 maybeSingle(){return this.run()} single(){return this.run()} then(resolve,reject){return (this.prior?Promise.resolve({data:[]}):this.run()).then(resolve,reject)}
}
global.mockClient=()=>({auth:{getUser:async token=>({data:{user:token==='op'?{id:'operator',app_metadata:{providers:['github']}}:null}})},rpc:async()=>({data:true}),from:()=>new Query()});
global.Deno={env:{get:k=>k==='PLAYER_PASS_OPERATOR_USER_ID'?'operator':'test'},serve:f=>{handler=f}};
global.fetch=async url=>new Response(JSON.stringify(url.includes('thursday-challenge')?{week,status:'frozen',event:'fight_club'}:url.includes('legends.json')?{standings:[...players,'NOP'].map(player=>({player}))}:pools));
const js=stripTypeScriptTypes(source,{mode:'strip'}).replace(/^import .*?;\n/,'const createClient=globalThis.mockClient;\n');
// The edge handler now imports the real multiplayer helper. Keep legacy
// assertions unchanged and load the shared module rather than stubbing it.
const multiplayer=require('./supabase/functions/fight-club-event/multiplayer-selection.mjs');
const importPattern=/^import \{([^}]+)\} from "\.\/multiplayer-selection\.mjs";\n/m;
const runnable=js.replace(importPattern, 'const {$1}=multiplayer;\n');
new Function('multiplayer',runnable)(multiplayer);
async function post(action,extra={},expected=200,token='op'){const r=await handler(new Request('https://test',{method:'POST',headers:{origin:'https://g1lgamesh20.github.io',authorization:'Bearer '+token},body:JSON.stringify({week,action,revision:row?.revision??0,...extra})}));const b=await r.json();assert.equal(r.status,expected,JSON.stringify(b));return b;}
(async()=>{
 await post('replay',{mode:'random',players},409);
 await post('begin',{players:['DON','SPC']},403,'other');
 await post('christmas_attendance',{players:['NOP','DON']},403,'other');
 await post('christmas_attendance',{players:['NOP','DON']});
 assert.equal(row.record.status,'attendance_only');
 global.window={};require('./fight-club-awards.js');
 let fellowship=window.arcadeDeriveFightClubAwards([{week,record:row.record}]);
 assert.equal(fellowship.length,2);assert(fellowship.every(a=>a.type==='legacy_christmas_fellowship_2026'));
 await post('christmas_attendance',{players:['UNKNOWN']},400);
 await post('begin',{players:['DON','SPC'],revision:row.revision-1},409);
 await post('begin',{players:['DON','SPC']});
 assert.deepEqual(row.record.christmas_fellowship_attendees,['NOP','DON']);
 await post('replay',{mode:'same',players:['DON','SPC']},409);
 await post('finish',{winner:'DON'});
 const official=structuredClone(row.record);
 await post('replay',{mode:'same',players:['DON','SPC']});
 assert.equal(row.record.bonus_rounds[0].event_id,official.event_id);
 assert.notEqual(row.record.bonus_rounds[0].games[0].id,official.games[0].id);
 await post('replay',{mode:'random',players},409);
 await post('bonus_finish',{winner:'SPC',revision:row.revision-1},409);
 await post('bonus_finish',{winner:'SPC'});
 await post('replay',{mode:'choose',event_id:'three_lives',players:['DON','SPC']},400);
 await post('replay',{mode:'choose',event_id:'three_lives',players});
 assert.equal(row.record.bonus_rounds[1].teams.length,2);
 await post('bonus_finish',{winner:'team1'});await post('bonus_correct',{winner:'team2'});
 await post('replay',{mode:'random',players});const latest=row.record.bonus_rounds.at(-1);
 const winner=latest.teams.length?'team1':latest.event_id==='boss_raid'?'boss':latest.participants[0];
 await post('bonus_finish',{winner});await post('end_night');await post('replay',{mode:'random',players},409);
 const {bonus_rounds,replay_closed,...unchanged}=row.record;
 assert.deepEqual(unchanged,official);assert.equal(bonus_rounds.length,3);assert(replay_closed);
 const awards=window.arcadeDeriveFightClubAwards([{week,record:row.record}]);
 assert.deepEqual(awards.filter(a=>a.type==='fight_club_victory').map(a=>a.player),['DON']);
 assert.equal(awards.filter(a=>a.type==='fight_club_participation').length,6);
 assert.deepEqual(awards.filter(a=>a.player==='NOP').map(a=>a.type),['legacy_christmas_fellowship_2026']);
 await post('christmas_attendance',{players:['NOP','DON','SPC']});assert.equal(row.record.status,'completed');assert.equal(row.record.winner,'DON');
 console.log('Offline official + three bonus rounds, same/choose/random, authorization, stale revisions, close and trophy isolation passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
