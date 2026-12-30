/* Passive Legends projections. No new score, award, or notification requests. */
(()=>{
 'use strict';
 const overlay=document.getElementById('arcade-attract');
 if(!overlay)return;
 const get=id=>document.getElementById(id);
 const el=(tag,copy,cls)=>{const n=document.createElement(tag);if(copy!==undefined)n.textContent=copy;if(cls)n.className=cls;return n;};
 const text=(id,copy='')=>{const n=get(id);if(n)n.textContent=copy;};
 const rows=id=>get(id);
 const handle=v=>typeof v==='string'&&/^[A-Z]{2,5}$/.test(v);
 const natural=v=>Number.isSafeInteger(v)&&v>=0;
 const positive=v=>natural(v)&&v>0;
 const clip=(v,max)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,max):'';
 const fmt=new Intl.NumberFormat('en-US');
 const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 const today=()=>{const p=Object.fromEntries(eastern.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
 const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const colorKeys=new Set(['red','orange','black','green','blue','purple','pink','grey','brown','white']);
 const portraits=new Set('BGR BOB DAY DON FO GPS KAK LEY MAB POD RDG RPS SMS SPC VJG'.split(' '));
 const identity=()=>window.__arcadeVerifiedPlayerPass?.player||'';
 const eligible=()=>!overlay.hidden&&!document.hidden;
 const maxAge=5*60*1000,retryAge=60*1000,limit=5;
 const caches={guy:{},duel:{},weekly:{}};
 const cursors={guy:0,duel:0,weekly:0,season:0};
 let weeklyIdentity='',seasonYear=null,duelPortraitEpoch=0;
 function resetCache(cache){cache.generation=(cache.generation||0)+1;cache.controller?.abort();cache.controller=null;cache.pending=null;cache.data=null;cache.at=0;cache.requested=0;}
 for(const c of Object.values(caches))resetCache(c);
 function fresh(c){return c.data&&Date.now()-c.at<maxAge;}
 function read(cache,fn,validate){
  if(!eligible()||cache.pending||fresh(cache)||cache.requested&&Date.now()-cache.requested<retryAge)return cache.pending;
  cache.requested=Date.now();cache.data=null;
  const ticket=cache.generation,controller=new AbortController();cache.controller=controller;
  let timeout;
  const deadline=new Promise((_,reject)=>{timeout=setTimeout(()=>{controller.abort();reject(Error('Attract read timed out'));},6500);});
  const work=Promise.race([Promise.resolve().then(()=>fn(controller.signal)),deadline]).then(raw=>{
   if(ticket!==cache.generation||!eligible())return;
   const data=validate(raw);
   if(data){cache.data=data;cache.at=Date.now();}
  }).catch(()=>{}).finally(()=>{
   clearTimeout(timeout);
   if(ticket===cache.generation){cache.pending=null;cache.controller=null;}
  });
  cache.pending=work;return work;
 }
 function validateGuy(data){
  if(!data||!dateOK(data.updated)||data.updated>today()||!Array.isArray(data.rows)||!data.rows.length)return null;
  const colors=new Map((Array.isArray(data.levels)?data.levels:[]).filter(x=>positive(x?.level)&&colorKeys.has(x.color)).map(x=>[x.level,x.color]));
  const seen=new Set(),result=[];
  for(const [i,r] of data.rows.entries()){
   if(!r||r.rank!==i+1||!handle(r.player)||seen.has(r.player)||!natural(r.points)||!positive(r.level))return null;
   seen.add(r.player);result.push({rank:r.rank,player:r.player,points:r.points,level:r.level,color:colors.get(Math.min(r.level,20))||'neutral',pending:r.rewardPending===true});
  }
  return {updated:data.updated,rows:result};
 }
 function validateWeekly(data){
  if(!data||!dateOK(data.week_start)||!dateOK(data.week_end)||data.week_end>=today()||Date.parse(data.week_end)-Date.parse(data.week_start)!==6*86400000||!Array.isArray(data.players))return null;
  const seen=new Set(),result=[];
  for(const r of data.players){
   if(!r||!handle(r.player)||seen.has(r.player)||!positive(r.rank)||!natural(r.correct)||r.correct>7||!natural(r.participation)||r.participation<r.correct||r.participation>7||!natural(r.active_streak))return null;
   seen.add(r.player);result.push({player:r.player,rank:r.rank,correct:r.correct,played:r.participation,streak:r.active_streak});
  }
  result.sort((a,b)=>a.rank-b.rank||a.player.localeCompare(b.player));
  return result.length?{start:data.week_start,end:data.week_end,rows:result}:null;
 }
 function validateDuels(raw){
  if(!Array.isArray(raw))return null;
  const seen=new Set(),result=[];
  for(const r of raw){
   if(!r||typeof r.key!=='string'||seen.has(r.key)||!handle(r.challenger)||!handle(r.opponent)||r.challenger===r.opponent||!clip(r.game,100)||!clip(r.detail,220)||!Number.isFinite(Date.parse(r.at))||Date.parse(r.at)>Date.now()||(r.winner!=null&&r.winner!==r.challenger&&r.winner!==r.opponent))continue;
   seen.add(r.key);result.push({key:r.key,challenger:r.challenger,opponent:r.opponent,game:clip(r.game,100),winner:r.winner||null,detail:clip(r.detail,220),at:r.at});
  }
  return result.length?result.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)):null;
 }
 function clearWeekly(resetCursor=false){
  resetCache(caches.weekly);weeklyIdentity='';if(resetCursor)cursors.weekly=0;
  leave('weekly-trivia');
 }
 function prepare(){
  if(!eligible())return;
  read(caches.guy,async signal=>{const r=await fetch('./guy-night-rankings.json',{cache:'no-store',signal});if(!r.ok)throw Error('Rankings unavailable');return r.json();},validateGuy);
  if(typeof window.arcadeReadAttractDuels==='function')read(caches.duel,()=>window.arcadeReadAttractDuels(),validateDuels);
  const name=identity();
  if(name!==weeklyIdentity){clearWeekly(true);weeklyIdentity=name;}
  if(name&&typeof window.arcadeReadAttractWeekly==='function'){
   read(caches.weekly,()=>window.arcadeReadAttractWeekly(),raw=>name===identity()?validateWeekly(raw):null);
  }
 }
 // Page all ranked players, not just the top five. Each screen remains legible.
 function page(items,key){
  if(!items.length)return {items:[],label:''};
  const pages=Math.ceil(items.length/limit),p=cursors[key]%pages;cursors[key]=(p+1)%pages;
  return {items:items.slice(p*limit,(p+1)*limit),label:pages>1?' • '+(p+1)+'/'+pages:''};
 }
 function rankCell(rank,player){const n=el('div',undefined,'attract-legends-player');n.append(el('span','#'+rank,'attract-legends-rank'),el('strong',player));return n;}
 function renderGuy(){
  if(!fresh(caches.guy))return false;
  const x=caches.guy.data,p=page(x.rows,'guy'),target=rows('attract-gn-rows');if(!target)return false;
  target.replaceChildren(...p.items.map(r=>{
   const n=el('div',undefined,'attract-legends-row attract-gn-row');
   const level=el('span','LV '+r.level,'attract-gn-level attract-gn-'+r.color);level.title=r.color==='neutral'?'Level '+r.level:r.color+' level '+r.level;
   const points=el('strong',fmt.format(r.points)+' PTS','attract-legends-points'),flag=el('span',r.pending?'!':'','attract-gn-flag');
   if(r.pending){flag.title='Recently leveled up — reward pending';flag.setAttribute('aria-label','Reward pending');}
   else flag.setAttribute('aria-hidden','true');
   n.append(rankCell(r.rank,r.player),points,level,flag);return n;
  }));
  const pending=x.rows.filter(r=>r.pending).map(r=>r.player);
  text('attract-gn-pending',pending.length?'LEVEL UP! '+pending.slice(0,5).join(' • ')+(pending.length>5?' +'+(pending.length-5):''):'');
  text('attract-gn-meta','WORKBOOK • '+x.updated+p.label);return true;
 }
 function renderSeason(){
  const target=rows('attract-season-rows');if(!target)return false;
  let s=typeof window.arcadeReadAttractSeason==='function'?window.arcadeReadAttractSeason():null;
  // The first season begins January 1, 2027 Eastern; no invented pre-season standings.
  if(!s&&today()<'2027-01-01')s={year:2027,state:'upcoming',rows:[]};
  if(!s||!positive(s.year)||s.year<2027||!Array.isArray(s.rows)||!['upcoming','active'].includes(s.state))return false;
  if(s.state==='active'&&s.year!==Number(today().slice(0,4)))return false;
  if(seasonYear!==s.year){seasonYear=s.year;cursors.season=0;}
  text('attract-season-title',s.year+' SEASON');target.replaceChildren();
  if(s.state==='upcoming'){text('attract-season-message','THE HUNT BEGINS JANUARY 1!');text('attract-season-meta','MIDNIGHT EASTERN • EVERYONE STARTS AT ZERO');return true;}
  const valid=s.rows.every(r=>r&&handle(r.player)&&positive(r.rank)&&positive(r.points)&&positive(r.count));
  if(!valid)return false;
  const p=page(s.rows,'season');
  target.replaceChildren(...p.items.map(r=>{const n=el('div',undefined,'attract-legends-row attract-season-row');n.append(rankCell(r.rank,r.player),el('strong',fmt.format(r.points)+' PTS','attract-legends-points'),el('span',r.count+' 🏆','attract-season-count'));return n;}));
  text('attract-season-message',p.items.length?'':'FIRST VERIFIED TROPHY TAKES THE LEAD!');
  text('attract-season-meta','CALENDAR YEAR • VERIFIED POINTS'+(dateOK(s.asOf)?' • '+s.asOf:'')+p.label);return true;
 }
 function renderWeekly(){
  if(!identity()||identity()!==weeklyIdentity||!fresh(caches.weekly))return false;
  const x=caches.weekly.data,p=page(x.rows,'weekly'),target=rows('attract-weekly-rows');if(!target)return false;
  target.replaceChildren(...p.items.map(r=>{
   const n=el('div',undefined,'attract-legends-row attract-weekly-row');
   const correct=el('strong',r.correct+'/7',r.correct===7?'attract-quiz-perfect':'');
   const played=el('strong',r.played+'/7',r.played===7?'attract-quiz-attendance':'');
   n.append(rankCell(r.rank,r.player),correct,played,el('span',r.streak?'🔥 '+r.streak:'0','attract-quiz-streak'));return n;
  }));
  text('attract-weekly-dates',x.start+' – '+x.end+' (ET)');
  const attendance=x.rows.filter(r=>r.played===7).length,perfect=x.rows.filter(r=>r.correct===7).length;
  text('attract-weekly-perfect','🏆 PERFECT WEEK: '+perfect+'  •  📅 PERFECT ATTENDANCE: '+attendance);
  text('attract-weekly-meta','STREAKS AS OF WEEK END'+p.label);return true;
 }
 function fighter(id,name,win,ticket){
  const n=get(id);if(!n)return false;
  const img=n.querySelector('img'),fallback=n.querySelector('.attract-result-portrait span');
  n.querySelector('strong').textContent=name;n.querySelector('small').textContent=win?'WINNER':'';
  n.classList.toggle('attract-result-winner',win);
  img.hidden=true;img.removeAttribute('src');img.alt='';fallback.hidden=false;
  if(portraits.has(name)){
   img.onload=()=>{if(ticket!==duelPortraitEpoch)return;img.hidden=false;fallback.hidden=true;};
   img.onerror=()=>{if(ticket!==duelPortraitEpoch)return;img.hidden=true;fallback.hidden=false;};
   img.alt='Pixel-art portrait of '+name;img.src='./player-portraits/'+name+'.png';
  }
  return true;
 }
 function renderDuel(){
  if(!fresh(caches.duel))return false;
  const list=caches.duel.data,r=list[cursors.duel++%list.length],ticket=++duelPortraitEpoch;
  if(!fighter('attract-duel-left',r.challenger,r.winner===r.challenger,ticket)||!fighter('attract-duel-right',r.opponent,r.winner===r.opponent,ticket))return false;
  text('attract-duel-game',r.game);
  text('attract-duel-verdict',r.winner?(r.winner+' WINS!'):/\b(?:tie|draw|tied)\b/i.test(r.detail)?'TIE GAME!':'DUEL COMPLETE');
  text('attract-duel-detail',r.detail);
  text('attract-duel-date',new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric'}).format(new Date(r.at)));
  return true;
 }
 function leave(stage){
  if(stage==='weekly-trivia'){
   rows('attract-weekly-rows')?.replaceChildren();for(const id of ['attract-weekly-dates','attract-weekly-perfect','attract-weekly-meta'])text(id);
  }
  if(stage==='duel-results'){
   ++duelPortraitEpoch;
   for(const id of ['attract-duel-left','attract-duel-right']){
    const n=get(id),img=n?.querySelector('img');if(img){img.onload=null;img.onerror=null;img.hidden=true;img.removeAttribute('src');img.alt='';}
    if(n){n.querySelector('strong').textContent='';n.querySelector('small').textContent='';n.classList.remove('attract-result-winner');n.querySelector('.attract-result-portrait span').hidden=false;}
   }
   for(const id of ['attract-duel-game','attract-duel-verdict','attract-duel-detail','attract-duel-date'])text(id);
  }
 }
 function clear(){
  for(const c of Object.values(caches))resetCache(c);
  weeklyIdentity='';leave('weekly-trivia');leave('duel-results');
  rows('attract-gn-rows')?.replaceChildren();rows('attract-season-rows')?.replaceChildren();
  for(const id of ['attract-gn-pending','attract-gn-meta','attract-season-title','attract-season-message','attract-season-meta'])text(id);
 }
 window.addEventListener('arcade-attract-weekly-invalidated',()=>clearWeekly(true));
 window.addEventListener('pagehide',clear);
 window.arcadeAttractLegends=Object.freeze({prepare,renderGuy,renderSeason,renderWeekly,renderDuel,leave,clear});
})();
