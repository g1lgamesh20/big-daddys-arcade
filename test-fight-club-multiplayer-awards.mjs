import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {enabledMultiplayerPool,buildMultiplayerRecord} from './supabase/functions/fight-club-event/multiplayer-selection.mjs';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(read('./fight-club-awards.js'),ctx);
const derive=rows=>JSON.parse(JSON.stringify(ctx.window.arcadeDeriveFightClubAwards(rows)));
const released=JSON.parse(read('./fight-club-multiplayer-catalog.json'));
assert.equal(released.production_enabled,false);
released.state='release';released.production_enabled=true;
for(const g of released.games)for(const p of g.profiles)if(p.readiness==='dry_run')p.production_enabled=true;
const players=Array.from({length:15},(_,i)=>'P'+(i+1));
const week='2027-03-18';
const complete=(r,i=0)=>{const team=r.teams[i];const winner=team?.id||r.participants[i];return {...r,status:'completed',winner,winners:team?.players||[winner]};};
const typePlayers=(awards,type)=>awards.filter(a=>a.type===type).map(a=>a.player).sort();
let cases=0,feedFixture;
const formats=new Set();
for(let n=2;n<=15;n++)for(const item of enabledMultiplayerPool(released,n)){
 const opening=buildMultiplayerRecord(item,players.slice(0,n),x=>x);
 const done=complete(opening),corrected=complete(opening,1);
 const row={week,record:done};
 assert.deepEqual(derive([{week,record:opening}]),[]);
 const aw=derive([row,row]);
 assert.deepEqual(typePlayers(aw,'fight_club_participation'),[...done.participants].sort());
 assert.deepEqual(typePlayers(aw,'fight_club_victory'),[...done.winners].sort());
 assert.equal(new Set(aw.map(a=>a.id)).size,aw.length);
 assert.deepEqual(typePlayers(derive([{week,record:corrected}]),'fight_club_victory'),[...corrected.winners].sort());
 // Same mode as a completed bonus round with a new participant, no bonus victory.
 const bonus=complete(buildMultiplayerRecord(item,players.slice(0,n-1).concat('NEW'),x=>x));
 const bonusCorrected=complete(bonus,1);
 const withBonus=rounds=>derive([{week,record:{...done,bonus_rounds:rounds}}]);
 const result=withBonus([bonus,bonusCorrected,{status:'open',participants:['OPEN']}]);
 assert.deepEqual(typePlayers(result,'fight_club_victory'),[...done.winners].sort());
 assert.deepEqual(typePlayers(result,'fight_club_second_wind'),[...bonus.participants].sort());
 assert.deepEqual(typePlayers(result,'fight_club_participation'),[...new Set([...done.participants,...bonus.participants])].sort());
 assert(!result.some(a=>a.player==='OPEN'||a.type==='fight_club_participation_5'));
 assert.deepEqual(withBonus([bonus]),withBonus([bonusCorrected]));
 // Five separate official nights unlock a participation milestone, even with two bonus rounds nightly.
 const weeks=Array.from({length:5},(_,i)=>({week:new Date(Date.UTC(2027,2,18+i*91)).toISOString().slice(0,10),record:{...done,bonus_rounds:[bonus,bonusCorrected]}}));
 assert.deepEqual(typePlayers(derive(weeks),'fight_club_participation_5'),[...new Set([...done.participants,...bonus.participants])].sort());
 if(item.game.name==='Mario Bros.'&&item.profile.format==='co_op'&&n===4)feedFixture=result;
 formats.add(item.profile.format);cases++;
}
assert.equal(formats.size,5);assert(feedFixture);
assert.equal(released.games.length,126);
console.log('PASS awards: '+cases+' enabled profile/attendance combinations across five formats, open/completed, correction, bonus-only attendance, dedupe and milestones');

// Verify actual page feed functions in isolation, rather than replacing their filtering logic.
const html=read('./index.html');
assert(html.indexOf('src="fight-club-awards.js?')<html.indexOf('id="legends-hub-stage1b-script"'));
const fixture=feedFixture;
const fetch=async url=>({ok:true,json:async()=>url.includes('verified-challenge-awards')?{schema_version:1,awards:[fixture[0]]}:url.includes('medals')?{alerts:[]}:{records:[]}});
const list=()=>({children:[],replaceChildren(){this.children=[];},append(x){this.children.push(x);}});
const pctx={window:{arcadeFetchFightClubAwards:async()=>fixture},fetch,awardsRequest:0,verifiedInboxPlayer:'P1',awardsList:list(),medalsList:list(),socialList:null,identityNote:{},inboxCard:(category,title,detail)=>({category,title,detail,dataset:{}}),makeTrophyInteractive:(card,award)=>{card.award=award;},refreshInboxSelection(){},loadInboxSocial(){}};
vm.createContext(pctx);
vm.runInContext(html.slice(html.indexOf('async function loadPersonalAwards(player){'),html.indexOf("window.addEventListener('arcade-player-pass-verification-started',clearPersonalAwards);")),pctx);
await pctx.loadPersonalAwards('P1');
assert.deepEqual(pctx.awardsList.children.map(c=>c.award.id).sort(),fixture.filter(a=>a.player==='P1').map(a=>a.id).sort());
pctx.verifiedInboxPlayer='P2';await pctx.loadPersonalAwards('P1');assert.equal(pctx.awardsList.children.length,0);
const publicStart=html.indexOf(' async function load(){',html.indexOf('id="legends-unified-activity-script"'));
const publicEnd=html.indexOf(' scopes.forEach(b=>b.addEventListener',publicStart);
const pub={window:{arcadeFetchFightClubAwards:async()=>fixture},fetch,loadDuels(){},loadDuelAwards(){},loadPrivateSecretEvents(){},newestFirst:(a,b)=>b.date.localeCompare(a.date),events:[],render(){}};
vm.createContext(pub);vm.runInContext(html.slice(publicStart,publicEnd),pub);await pub.load();
assert.deepEqual(Array.from(pub.events,a=>a.key).sort(),fixture.map(a=>'award:'+a.id).sort());
assert(pub.events.every(a=>a.kind==='achievements'));
console.log('PASS actual Legends Hub loaders: first-load source order, public achievements, private Player Pass filter, duplicate IDs, stale identity guard');
