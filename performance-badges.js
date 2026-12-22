/* Display-only, temporary badges. No trophy issuance or points changes. */
(function(root){
'use strict';
const meta=Object.freeze({
 reigning:['🏆','Reigning Champion','Most recent verified Thursday Arcade Challenge winner.'],
 on_fire:['🔥','On Fire','Seven or more consecutive verified Daily Challenge participation days.'],
 brainiac:['🧠','Brainiac','Seven or more consecutive correct Daily Retro Trivia answers.'],
 rising:['📈','Rising Star','Largest positive Overall Leaders points gain compared with the recorded snapshot seven Eastern calendar days ago.'],
 birthday:['🎂','Birthday Legend','Birthday week: three days before through three days after the birthday.'],
 unstoppable:['🥊','The Unstoppable','Three consecutive verified Duel wins; a defeat, tie or forfeiture breaks the streak.']
});
const day=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const num=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const d=Date.parse(s+'T00:00:00Z');return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s?d/86400000:NaN;};
const key=n=>String(n||'').trim().toUpperCase();
function derive(ledger,feed,birthdays,server,now=new Date()){
 const today=num(day(now)),result=new Map(),plays=new Map();
 const add=(player,badge)=>{const p=key(player);if(!p||!Object.hasOwn(meta,badge))return;if(!result.has(p))result.set(p,new Set());result.get(p).add(badge);};
 const awards=Array.isArray(ledger?.awards)&&ledger.schema_version===1?ledger.awards:[];
 const champs=awards.filter(a=>a?.type==='thursday_champion'&&num(a.date)<=today);
 const latest=Math.max(-Infinity,...champs.map(a=>num(a.date)));
 for(const a of champs)if(num(a.date)===latest)add(a.player,'reigning');
 const record=(p,d)=>{const n=num(d),name=key(p);if(!name||!Number.isFinite(n)||n>today)return;if(!plays.has(name))plays.set(name,new Set());plays.get(name).add(n);};
 if(ledger?.schema_version===1&&Array.isArray(ledger.verified_plays))for(const p of ledger.verified_plays)if(p?.kind==='daily'&&String(p.event_key||'').startsWith('daily:'))record(p.player,p.date);
 for(const a of awards)if(a?.type==='daily_champion')record(a.player,a.date);
 for(const [p,dates] of plays){let n=dates.has(today)?today:today-1;let streak=0;while(dates.has(n)){n--;streak++;}if(streak>=7)add(p,'on_fire');}
 const stamp=new Date(feed?.updated_at||0);const currentDay=Number.isFinite(stamp.getTime())?num(day(stamp)):NaN;
 const baseDay=new Date((today-7)*86400000).toISOString().slice(0,10);
 const prior=feed?.points_history?.[baseDay];
 if(currentDay===today&&prior&&typeof prior==='object'&&Array.isArray(feed.standings)){
   let best=0,winners=[];
   for(const row of feed.standings){
     const p=key(row?.player),a=row?.points,b=prior[p];
     if(!p||!Number.isSafeInteger(a)||!Object.hasOwn(prior,p)||!Number.isSafeInteger(b))continue;
     const gain=a-b;if(gain>best){best=gain;winners=[p];}else if(gain===best&&gain>0)winners.push(p);
   }
   for(const p of winners)add(p,'rising');
 }
 if(Array.isArray(birthdays))for(const p of birthdays)add(p,'birthday');
 if(Array.isArray(server))for(const b of server)if(b&&['brainiac','unstoppable'].includes(b.badge)&&Date.parse(b.verified_until)>now.getTime())add(b.player,b.badge);
 return result;
}
if(typeof module!=='undefined'&&module.exports){module.exports={derive,meta};return;}
let pending=null,loadedAt=0,previous=new Map();
const read=async file=>{const r=await root.arcadeReadFeed(file);if(!r.ok)throw Error('Unavailable');return r.json();};
const server=async()=>{const r=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/arcade_performance_badges?select=player,badge,verified_until',{headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'},cache:'no-store'});if(!r.ok)throw Error('Unavailable');return r.json();};
root.arcadePerformanceBadgeMeta=meta;
root.arcadeFetchPerformanceBadges=function(){
 if(pending)return pending;
 if(Date.now()-loadedAt<15000)return Promise.resolve(previous);
 pending=(async()=>{
   const results=await Promise.allSettled([read('verified-challenge-awards.json'),read('legends.json'),Promise.resolve().then(()=>root.arcadeBirthdaySpotlight?.badgePlayers?.()||[]),server()]);
   const values=results.map(x=>x.status==='fulfilled'?x.value:null);
   previous=derive(...values);loadedAt=Date.now();return previous;
 })().finally(()=>{pending=null;});
 return pending;
};
})(typeof window==='undefined'?globalThis:window);
