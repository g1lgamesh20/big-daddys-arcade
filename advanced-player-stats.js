/* Advanced Player Cards: read-only public scoreboard, verified ledger and completed Duel events. */
(function(root){
'use strict';
const name=v=>String(v||'').trim().toUpperCase();
const num=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const pdate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d?Date.parse(d+'T00:00:00Z')/86400000:null;
function eastern(now){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
function dailyStreak(player,ledger,now=new Date()){
 if(ledger?.schema_version!==1||!Array.isArray(ledger.awards)||!Array.isArray(ledger.verified_plays))return null;
 const today=pdate(eastern(now)),days=new Set();
 const add=(p,d)=>{const n=pdate(d);if(name(p)===player&&n!==null&&n<=today)days.add(n);};
 for(const x of ledger.verified_plays)if(x?.kind==='daily'&&String(x.event_key||'').startsWith('daily:'))add(x.player,x.date);
 for(const x of ledger.awards)if(x?.type==='daily_champion')add(x.player,x.date);
 let current=0,at=days.has(today)?today:today-1;
 while(days.has(at)){current++;at--;}
 let longest=0,run=0,prev=-Infinity;
 for(const d of [...days].sort((a,b)=>a-b)){run=d===prev+1?run+1:1;longest=Math.max(longest,run);prev=d;}
 return {current,longest,days:days.size};
}
function duelOutcomes(player,events){
 if(!Array.isArray(events))return null;
 const byId=new Map(),p=name(player);
 for(const e of events){
  if(!e||e.event_type!=='completed'||typeof e.duel_id!=='string'||!Number.isFinite(Date.parse(e.occurred_at)))continue;
  const a=name(e.challenger_name),b=name(e.opponent_name),w=name(e.winner_name);
  if(a===b||!a||!b||(a!==p&&b!==p)||!['played','challenger_no_show','opponent_no_show','double_no_show'].includes(e.resolution_type))continue;
  if(w&&w!==a&&w!==b)continue;
  if(e.resolution_type==='played'&&(num(e.challenger_score)===null||num(e.opponent_score)===null))continue;
  if(e.resolution_type==='double_no_show'&&w)continue;
  if(e.resolution_type==='challenger_no_show'&&w!==b||e.resolution_type==='opponent_no_show'&&w!==a)continue;
  const result=e.resolution_type==='double_no_show'?'void':!w?'tie':w===p?'win':'loss';
  const own=a===p?e.challenger_score:e.opponent_score,other=a===p?e.opponent_score:e.challenger_score;
  const gap=e.resolution_type==='played'&&result!=='tie'&&Math.max(own,other)>0?Math.abs(own-other)/Math.max(own,other):null;
  const item={id:e.duel_id,rival:a===p?b:a,result,game:String(e.game_name||'Unknown game'),date:e.occurred_at,own:num(own),other:num(other),gap,noShow:e.resolution_type!=='played'};
  if(!byId.has(item.id)||Date.parse(byId.get(item.id).date)<Date.parse(item.date))byId.set(item.id,item);
 }
 return [...byId.values()].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||a.id.localeCompare(b.id));
}
function duelSummary(rows){
 if(rows===null)return null;
 let wins=0,losses=0,ties=0,voids=0,longest=0,current=0,played=0,noShowWins=0;
 for(const r of rows){
  if(!r.noShow)played++;
  if(r.result==='win'){wins++;current++;longest=Math.max(longest,current);if(r.noShow)noShowWins++;}
  else{current=0;if(r.result==='loss')losses++;else if(r.result==='tie')ties++;else voids++;}
 }
 const decided=wins+losses+ties;
 const decisive=result=>rows.filter(r=>r.result===result&&r.gap!==null).sort((a,b)=>b.gap-a.gap||Date.parse(b.date)-Date.parse(a.date))[0]||null;
 return {wins,losses,ties,voids,played,noShowWins,longest,current,rate:decided?Math.round(100*wins/decided):null,bigWin:decisive('win'),bigLoss:decisive('loss')};
}
function compute(p,feed,ledger,earned,events,history,now=new Date()){
 const player=name(p.player),row=Array.isArray(feed?.standings)?feed.standings.find(x=>name(x.player)===player):null;
 const current=row||p,games=num(current.games),gold=num(current.gold),silver=num(current.silver),bronze=num(current.bronze);
 const podium=[gold,silver,bronze].every(v=>v!==null)?gold+silver+bronze:null;
 const coverage=feed?.player_game_stats?.[player],strongest=Array.isArray(coverage?.strongest)?coverage.strongest.slice(0,8):
  (Array.isArray(feed?.champions)?feed.champions.filter(x=>name(x.player)===player).slice(0,8).map(x=>({game:x.game,rank:1})):null);
 const categories=coverage?.categories&&typeof coverage.categories==='object'?Object.entries(coverage.categories).filter(([k,v])=>k&&num(v)!==null).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])):null;
 const rows=duelOutcomes(player,events),rivals=rows===null?null:[...new Set(rows.map(r=>r.rival))].map(rival=>({rival,rows:rows.filter(r=>r.rival===rival)})).sort((a,b)=>b.rows.length-a.rows.length||a.rival.localeCompare(b.rival));
 const today=eastern(now),base=pdate(today)-7,key=new Date(base*86400000).toISOString().slice(0,10),snapshot=feed?.points_history?.[key];
 let gain=null;
 if(feed?.updated_at&&Number.isFinite(Date.parse(feed.updated_at))&&eastern(new Date(feed.updated_at))===today&&snapshot&&Object.hasOwn(snapshot,player)&&num(snapshot[player])!==null&&num(current.points)!==null)gain=current.points-snapshot[player];
 const best=history?.schema_version===1&&history.best&&Object.hasOwn(history.best,player)?history.best[player]:null;
 const liveRanks=history?.schema_version===1&&history.snapshots?.[today];
 const oldRanks=history?.schema_version===1&&history.snapshots?.[key];
 const delta=liveRanks&&oldRanks&&Number.isSafeInteger(liveRanks[player])&&Number.isSafeInteger(oldRanks[player])?oldRanks[player]-liveRanks[player]:null;
 const trophyTypes=(earned||[]).filter(x=>name(x.player)===player).map(x=>String(x.type||''));
 const milestone=prefix=>Math.max(0,...trophyTypes.filter(t=>t.startsWith(prefix)&&/^\d+$/.test(t.slice(prefix.length))).map(t=>Number(t.slice(prefix.length))));
 return {player,current,rank:row?feed.standings.indexOf(row)+1:p.rank,games,gold,silver,bronze,podiumRate:games&&podium!==null?Math.round(100*podium/games):null,coverageReady:Array.isArray(coverage?.strongest),strongest,categories,duels:duelSummary(rows),rivals,gain,best,delta,daily:dailyStreak(player,ledger,now),triviaStreak:milestone('trivia_streak_'),triviaCorrect:milestone('trivia_correct_')};
}
if(typeof module!=='undefined'&&module.exports){module.exports={compute,dailyStreak,duelOutcomes,duelSummary};return;}
const api='https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/arcade_duel_public_events?select=duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,occurred_at,challenger_score,opponent_score,resolution_type&event_type=eq.completed&order=occurred_at.asc,duel_id.asc';
let pending=null,last=null,loaded=0;const chosen=new Map();
const safe=async fn=>{try{return await fn();}catch{return null;}};
const feed=async path=>{const r=await root.arcadeReadFeed(path);if(!r.ok)throw Error('Unavailable');return r.json();};
async function duels(){
 const rows=[];
 for(let offset=0;offset<=100000;offset+=100){
  const r=await fetch(api+'&limit=100&offset='+offset,{headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'},cache:'no-store',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined});
  if(!r.ok)throw Error('Duel history unavailable');const page=await r.json();if(!Array.isArray(page))throw Error('Invalid Duel history');rows.push(...page);if(page.length<100)return rows;
 }
 throw Error('Duel pagination limit');
}
function load(){
 if(pending)return pending;if(last&&Date.now()-loaded<60000)return Promise.resolve(last);
 pending=Promise.all([safe(()=>feed('legends.json')),safe(()=>feed('verified-challenge-awards.json')),safe(duels),safe(async()=>{const r=await fetch('./trophy-hunter-rank-history.json',{cache:'no-store'});if(!r.ok)throw Error('Unavailable');return r.json();}),safe(()=>root.arcadeFetchTriviaAwards?.())])
 .then(x=>{last=x;loaded=Date.now();return x;}).finally(()=>{pending=null;});return pending;
}
const el=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
const fmt=n=>n===null||n===undefined?'—':Number(n).toLocaleString('en-US');
const signed=n=>n===null?'—':(n>0?'+':'')+fmt(n);
function group(host,title){const x=el('section','advanced-stat-section');x.append(el('h4',null,title));host.append(x);return x;}
function metrics(host,items){const grid=el('div','advanced-stat-grid');for(const [label,v] of items){const cell=el('div','advanced-stat-cell');cell.append(el('strong',null,String(v)),el('span',null,label));grid.append(cell);}host.append(grid);}
function note(host,txt){host.append(el('p','advanced-stat-note',txt));}
function details(host,d){
 if(!d)return;
 metrics(host,[['Wins',d.wins],['Losses',d.losses],['Ties',d.ties],['Win rate',d.rate===null?'—':d.rate+'%'],['Current win streak',d.current],['Best win streak',d.longest]]);
 note(host,d.played+' played • '+d.noShowWins+' no-show wins • '+d.voids+' double no-shows. Win rate excludes double no-shows.');
 for(const [label,r] of [['Most decisive win',d.bigWin],['Most decisive loss',d.bigLoss]])if(r){const row=el('div','advanced-stat-result');row.append(el('strong',null,label),el('span',null,r.game+' vs '+r.rival+' · '+Math.round(r.gap*100)+'% score gap'));host.append(row);}
 if(d.bigWin||d.bigLoss)note(host,'Score gap is the absolute difference divided by the larger recorded value; only played Duels qualify.');
}
async function mount(host,p,earned){
 host.replaceChildren(el('p','advanced-stat-note','LOADING VERIFIED STATS…'));
 const [f,l,d,h,t]=await load();if(!host.isConnected)return;
 const data=compute(p,f,l,[...earned,...(Array.isArray(t)?t:[])],d,h);
 host.replaceChildren();
 const career=group(host,'🏆 CAREER RECORDS');
 metrics(career,[['Overall rank','#'+fmt(data.rank)],['iScored points',fmt(data.current.points)],['Ranked games',fmt(data.games)],['Podium rate',data.podiumRate===null?'—':data.podiumRate+'%'],['Gold',fmt(data.gold)],['Silver',fmt(data.silver)],['Bronze',fmt(data.bronze)]]);
 note(career,'Current scoreboard positions; podium rate = gold, silver and bronze positions divided by ranked games.');
 const mastery=group(host,'🎮 GAME MASTERY');
 if(data.strongest?.length){for(const x of data.strongest){const row=el('div','advanced-stat-result');row.append(el('strong',null,String(x.game)),el('span',null,'#'+x.rank+(Number.isSafeInteger(x.competitors)?' of '+x.competitors:'')));mastery.append(row);}}
 else note(mastery,'No verified ranked games available.');
 if(!data.coverageReady)note(mastery,'Showing first-place games only until the next full summary refresh.');
 else note(mastery,'Best current positions first; ties ordered by number of competitors.');
 if(data.categories?.length){const box=el('div','advanced-stat-categories');for(const [label,n] of data.categories){const row=el('div','advanced-stat-result');row.append(el('strong',null,label),el('span',null,fmt(n)+' ranked games'));box.append(row);}mastery.append(box);note(mastery,'Library category coverage, not play frequency or genre preference.');}
 const duel=group(host,'⚔️ DUEL STATISTICS');if(data.duels)details(duel,data.duels);else note(duel,'Verified completed Duel history is temporarily unavailable.');
 const rival=group(host,'🥊 RIVALRIES');
 if(data.rivals?.length){
  const select=el('select','advanced-stat-select');select.setAttribute('aria-label','Choose a Duel rival');
  for(const r of data.rivals){const opt=el('option',null,r.rival+' ('+r.rows.length+' finished)');opt.value=r.rival;select.append(opt);}
  if(data.rivals.some(r=>r.rival===chosen.get(data.player)))select.value=chosen.get(data.player);
  const results=el('div','advanced-stat-rival-result');const update=()=>{const r=data.rivals.find(x=>x.rival===select.value);if(r){chosen.set(data.player,r.rival);results.replaceChildren();details(results,duelSummary(r.rows));}};
  select.addEventListener('change',update);rival.append(select,results);update();
 }else note(rival,data.rivals?'No completed head-to-head Duels recorded yet.':'Rivalry history temporarily unavailable.');
 const trends=group(host,'📈 PERFORMANCE TRENDS');
 metrics(trends,[['Points change · 7 days',signed(data.gain)],['Trophy rank movement · 7 days',data.delta===null?'—':data.delta>0?'▲ '+data.delta:data.delta<0?'▼ '+(-data.delta):'Unchanged'],['Recorded best trophy rank',data.best?'#'+data.best.rank:'—']]);
 if(data.best?.date)note(trends,'Best trophy rank first observed '+data.best.date+'.');
 note(trends,'Seven-day comparisons require real recorded snapshots; no historical rank is estimated.');
 const streak=group(host,'🔥 STREAKS');
 metrics(streak,[['Current Daily Challenge streak',data.daily?data.daily.current+' days':'—'],['Best verified Daily streak',data.daily?data.daily.longest+' days':'—'],['Verified Daily days',data.daily?fmt(data.daily.days):'—'],['Trivia correct streak milestone',data.triviaStreak?data.triviaStreak+' days':'—'],['Trivia correct answers milestone',data.triviaCorrect?fmt(data.triviaCorrect):'—']]);
 note(streak,'Daily Challenge participation is verified by the ledger; trivia figures are earned public trophy milestones, not exact private answer totals.');
}
root.arcadeAdvancedPlayerStats={mount};
})(typeof window==='undefined'?globalThis:window);
