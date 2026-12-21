import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCatalog,eligibleProfiles,competitiveVariants,assignOpening} from './supabase/functions/fight-club-event/multiplayer-catalog.mjs';
const c=JSON.parse(readFileSync(new URL('./fight-club-multiplayer-catalog.json',import.meta.url)));
assert.equal(validateCatalog(c),true);
for(let n=2;n<=15;n++){
 const v=competitiveVariants(c,n);
 assert(v.three_way.every(x=>n%3===0&&x.profile.heat_size===3));
 assert(v.four_way.every(x=>n%4===0&&x.profile.heat_size===4));
 assert(v.two_on_two.every(x=>n%2===0&&n>=4&&x.profile.team_size===2));
 for(const {game,profile,qualification} of eligibleProfiles(c,n,{includeReview:true})){
   assert(profile.simultaneous_players<=4);
   assert(qualification);
   assert(!profile.production_enabled);
   assert(!['hold','removed','reserve','legacy'].includes(game.status));
 }
 console.log(n, Object.fromEntries(Object.entries(v).map(([k,a])=>[k,a.length])));
}
assert(competitiveVariants(c,3).three_way.some(x=>x.game.name==='Rampart'));
assert(competitiveVariants(c,4).four_way.some(x=>x.game.name==='Warlords'));
assert(competitiveVariants(c,4).two_on_two.some(x=>x.game.name==='Pong Doubles'));
for(const format of ['co_op','frenemies'])assert(eligibleProfiles(c,4).some(x=>x.game.name==='Double Dragon'&&x.profile.format===format));
for(const name of ['Stone Ball','Pong Doubles','NBA Jam / Tournament Edition','NHL Open Ice','Hit the Ice','Saturday Night Slam Masters','The Main Event',"NHL '94",'General Chaos']){
 assert(competitiveVariants(c,4).two_on_two.some(x=>x.game.name===name),name);
 assert(!eligibleProfiles(c,3).some(x=>x.game.name===name&&x.profile.outcome==='team'));
}
assert(!eligibleProfiles(c,4,{includeReview:true}).some(x=>x.game.name==='Looney Tunes B-Ball'));
assert(!competitiveVariants(c,6).four_way.length);
assert(!competitiveVariants(c,9).two_on_two.length);
assert(!eligibleProfiles(c,4,{hardware:['cabinet']}).some(x=>x.profile.hardware==='pong_table'));
assert(!eligibleProfiles(c,4).some(x=>x.game.name==='Power Stone 2'));
assert(eligibleProfiles(c,4,{includeReview:true}).some(x=>x.game.name==='Power Stone 2'));
assert.deepEqual(eligibleProfiles(c,1),[]);
assert.deepEqual(eligibleProfiles(c,16),[]);
for (const mutation of [
 x=>x.games.push(x.games[0]),
 x=>x.production_enabled=true,
 x=>{const p=x.games.flatMap(g=>g.profiles)[0];p.simultaneous_players=5;},
 x=>{const p=x.games.flatMap(g=>g.profiles).find(p=>p.format==='multiplayer_frenzy');p.attendance.push(5);p.qualification['5']='bad';},
 x=>{const g=x.games.find(g=>g.profiles.length);g.status='removed';},
]){const broken=structuredClone(c);mutation(broken);assert.throws(()=>validateCatalog(broken));}
console.log('PASS: catalog, attendance 2–15, hardware, gating and invalid data checks.');

assert(competitiveVariants(c,6,{includeReview:true}).three_way.length>0);
assert(competitiveVariants(c,12,{includeReview:true}).four_way.length>0);
for(let n=2;n<=15;n++){
 const order=Array.from({length:n},(_,i)=>'P'+(i+1));
 for(const {profile} of eligibleProfiles(c,n,{includeReview:true})){
  const a=assignOpening(profile,order);
  const members=a.teams.length?a.teams.flatMap(t=>t.players):a.heats.length?a.heats.flat():a.order;
  assert.deepEqual([...members].sort(),[...order].sort());
  assert(a.heats.every(h=>h.length<=4));
  assert(a.teams.every(t=>t.players.length<=4));
 }
}
console.log('PASS: every candidate opening assignment includes each participant exactly once.');

// Expanded pool: game-specific rules, all requested Frenzy counts and exclusions.
for(const n of [3,6,9,4,8,12]){
 const v=competitiveVariants(c,n);
 const b=(n%4===0?v.four_way:v.three_way).find(x=>x.game.name==='Bomberman');
 assert(b, 'Bomberman for '+n);
 assert.match(b.profile.rule,/CPU slots OFF/);
 if(n===6||n===12)assert.match(b.qualification,/human final/);
}
for(const name of ['Gauntlet II','Rampage World Tour','Mercs','Gain Ground','Golden Axe: Revenge of Death Adder'])
 assert(eligibleProfiles(c,12).some(x=>x.game.name===name&&x.profile.format==='themed_battles'),name);
for(const name of ['Pig Out','WWF WrestleFest','Power Stone 2','Crash Bash','Barricade'])
 assert(![3,4,6,8,9,12].some(n=>eligibleProfiles(c,n).some(x=>x.game.name===name)),name);
assert([3,4,6,8,9,12].every(n=>eligibleProfiles(c,n,{productionOnly:true}).length===0));
// DON: no operator-imposed time limits. Native game timers and match units stay.
for(const g of c.games)for(const p of g.profiles){
 assert(!/\b(?:three|3|five|5)[ -]minute|cutoff|time limit/i.test(p.rule),g.name+': '+p.id);
}
