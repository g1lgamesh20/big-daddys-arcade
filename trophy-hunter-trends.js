/* Trophy Hunters: verified public awards only, observed Eastern-day rank history. */
(function(root){
'use strict';
const METRIC=(typeof module!=='undefined'&&module.exports?require('./trophy-points.js'):root.arcadeTrophyPoints).METRIC;
const API='https://jrqzwlowxofnyqpmjgkg.supabase.co';
const KEY='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
function day(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function shift(d,n){const t=Date.parse(d+'T00:00:00Z');if(!Number.isFinite(t))throw Error('Invalid calendar date');return new Date(t+n*86400000).toISOString().slice(0,10);}
function validDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&shift(d,0)===d;}
function validRank(n){return Number.isSafeInteger(n)&&n>0;}
function record(previous,ranks,now=new Date(),metric=METRIC){
 const today=day(now),first=shift(today,-7);
 if(!Array.isArray(ranks)||ranks.some(r=>typeof r.player!=='string'||!r.player.trim()||!validRank(r.rank)))throw Error('Invalid ranks');
 if(previous?.schema_version!==1||previous.metric!==metric||!validDate(previous.started_on)||!previous.snapshots||!previous.best||typeof previous.snapshots!=='object'||typeof previous.best!=='object'||Array.isArray(previous.snapshots)||Array.isArray(previous.best))throw Error('Invalid rank history: refusing to replace');
 if(previous.started_on>today||previous.updated_at&&Date.parse(previous.updated_at)>now.getTime())throw Error('Rank history is newer than observation');
 const snapshots=Object.fromEntries(Object.entries(previous.snapshots).filter(([d,v])=>validDate(d)&&d>=first&&d<=today&&v&&typeof v==='object'&&!Array.isArray(v)));
 const best=Object.fromEntries(Object.entries(previous.best).filter(([p,v])=>p&&validRank(v?.rank)&&validDate(v?.date)&&v.date>=previous.started_on&&v.date<=today));
 if(Object.keys(best).length!==Object.keys(previous.best).length)throw Error('Invalid stored personal best');
 snapshots[today]=Object.fromEntries(ranks.map(r=>[r.player,r.rank]));
 for(const r of ranks)if(!Object.hasOwn(best,r.player)||r.rank<best[r.player].rank)Object.defineProperty(best,r.player,{value:{rank:r.rank,date:today},enumerable:true,writable:true,configurable:true});
 return {schema_version:1,metric,started_on:previous.started_on,updated_at:now.toISOString(),snapshots,best};
}
function initial(now=new Date(),metric=METRIC){return {schema_version:1,metric,started_on:day(now),updated_at:null,snapshots:{},best:{}};}
function movement(history,player,rank,now=new Date(),metric=METRIC){
 const d=day(now),base=shift(d,-7),snapshot=history?.schema_version===1&&history.metric===metric?history.snapshots?.[base]:null;
 if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))return {kind:'pending',text:'—',label:'Seven-day comparison unavailable'};
 if(!Object.hasOwn(snapshot,player))return {kind:'new',text:'NEW',label:'New to the ranked leaderboard since '+base};
 const former=snapshot[player];if(!validRank(former)||!validRank(rank))return {kind:'pending',text:'—',label:'Seven-day comparison unavailable'};
 const n=former-rank;
 return n>0?{kind:'up',text:'▲ '+n,label:'Up '+n+' places in seven days'}:n<0?{kind:'down',text:'▼ '+(-n),label:'Down '+(-n)+' places in seven days'}:{kind:'same',text:'—',label:'Rank unchanged in seven days'};
}
function bestFor(history,player,metric=METRIC){const b=history?.schema_version===1&&history.metric===metric&&history.best&&Object.hasOwn(history.best,player)?history.best[player]:null;return validRank(b?.rank)&&validDate(b?.date)?b:null;}
async function fetchDynamic(adapters,fetchImpl=fetch){
 if(!Array.isArray(adapters.arcadeDuelAchievementCatalog)||!Array.isArray(adapters.arcadeTriviaAchievementCatalog)||typeof adapters.arcadeDeriveFightClubAwards!=='function')throw Error('Award projections unavailable');
 async function read(url,options={}){
  const r=await fetchImpl(url,{...options,cache:'no-store',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined,headers:{apikey:KEY,...options.headers}});
  if(!r.ok)throw Error('Verified awards unavailable');
  return r.json();
 }
 async function pages(url,options){
  const rows=[];
  for(let offset=0;;offset+=100){
   const page=await read(url+(url.includes('?')?'&':'?')+'limit=100&offset='+offset,options);
   if(!Array.isArray(page))throw Error('Invalid awards page');
   rows.push(...page);
   if(page.length<100)return rows;
   if(offset>=100000)throw Error('Award page safety limit');
  }
 }
 const [duels,trivia,fight,heroes]=await Promise.all([
  pages(API+'/rest/v1/rpc/arcade_duel_permanent_awards?order=id.asc',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),
  pages(API+'/rest/v1/arcade_trivia_awards?select=type,player,date,verified_at&order=type.asc,player.asc,date.asc',{}),
  read(API+'/functions/v1/fight-club-event'),
  pages(API+'/rest/v1/rpc/arcade_guy_night_permanent_awards?order=id.asc',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 ]);
 if(fight?.ok!==true||!Array.isArray(fight.events))throw Error('Invalid Fight Club evidence');
 const duelTypes=new Set(adapters.arcadeDuelAchievementCatalog.map(x=>x[0]));duelTypes.add('divine_god_of_war');
 const triviaTypes=new Set(adapters.arcadeTriviaAchievementCatalog.map(x=>x[0]));
 const duelAwards=duels.filter(x=>x&&duelTypes.has(x.type)&&typeof x.id==='string'&&typeof x.player==='string');
 const triviaAwards=trivia.filter(x=>x&&triviaTypes.has(x.type)&&typeof x.player==='string'&&/^[A-Z0-9 ]{1,24}$/.test(x.player)&&validDate(x.date)&&Number.isFinite(Date.parse(x.verified_at))).map(x=>({...x,id:x.type+':'+x.player+(x.type==='trivia_year_360'?':'+x.date.slice(0,4):''),...(x.type==='trivia_year_360'?{event_year:Number(x.date.slice(0,4))}:{})}));
 const heroAwards=heroes.filter(x=>x?.type==='secret_everyday_hero'&&typeof x.player==='string'&&x.id===x.type+':'+x.player&&validDate(x.date)&&Number.isFinite(Date.parse(x.verified_at)));
 return [...duelAwards,...adapters.arcadeDeriveFightClubAwards(fight.events),...triviaAwards,...heroAwards];
}
const api={METRIC,day,shift,record,initial,movement,bestFor,fetchDynamic};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.arcadeTrophyHunterTrends=api;
})(typeof window==='undefined'?globalThis:window);
