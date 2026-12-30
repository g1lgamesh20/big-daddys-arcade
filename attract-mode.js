/* Hall of Legends Attract Mode Phase 2.
   Read-only from public content, the Olympic historical archive, closed trivia reveal and verified private Moments; never publish or award.
   Single 60-second idle clock; independently rotate arcade display modes. */
(() => {
 'use strict';
 const overlay=document.getElementById('arcade-attract');
 const toggle=document.getElementById('arcade-attract-enabled');
 if(!overlay||!toggle)return;
 const exitButton=document.getElementById('arcade-attract-exit');
 const stages=Array.from(overlay.querySelectorAll('[data-attract-stage]'));
 const board=document.getElementById('attract-crt-rows');
 const medalPlayer=document.getElementById('attract-medal-player');
 const medalGame=document.getElementById('attract-medal-game');
 const medalHeading=document.getElementById('attract-medal-heading');
 const storageKey='big-daddys-arcade-attract-enabled-v1';
 const IDLE_MS=60000, STAGE_MS=8500, TRIVIA_STAGE_MS=24000, FACT_STAGE_MS=15000, WANTED_STAGE_MS=10000, SCUMBAG_STAGE_MS=10000, HERO_STAGE_MS=10000, MOMENTS_STAGE_MS=20000, LEGENDS_STAGE_MS=14000, DUEL_RESULTS_MS=16000, RETRO_STAGE_MS=12000;
 let enabled=true,idleTimer=null,rotation=null,stageIndex=0,medalIndex=0,priorFocus=null;
 try{enabled=localStorage.getItem(storageKey)!=='false';}catch(_){}
 toggle.checked=enabled;
 function visible(node){
  return Boolean(node&&!node.hidden&&node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden');
 }
 function isBlocked(){
  const active=document.activeElement;
  const dialogs=Array.from(document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden]):not(#arcade-attract)'));
  const panels=['arcade-settings-panel','arcade-test-lab-panel'].map(id=>document.getElementById(id));
  // A closed ancestor can leave a nested details element open but invisible.
  // A focused checkbox/button is not active text entry.
  return document.hidden||dialogs.some(visible)||panels.some(p=>p?.open&&visible(p))||
   Boolean(visible(active)&&active.matches('textarea,select,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),[contenteditable=true]'));
 }
 function refreshCRT(){
  if(!board)return;
  const fragment=document.createDocumentFragment();
  const rows=Array.from(document.querySelectorAll('#leaders-all .leaders-full-row')).slice(0,10);
  rows.forEach((source,i)=>{
   const cells=source.querySelectorAll('button,span');
   if(cells.length<2)return;
   const line=document.createElement('div');
   line.className='attract-crt-row';
   const rank=document.createElement('span');
   rank.className='attract-crt-rank';
   rank.textContent=String(i+1).padStart(2,'0');
   const player=document.createElement('span');
   player.className='attract-crt-player';
   // Name comes from the actual leaderboard row, not an invented sample.
   player.textContent=(cells[0].textContent||'').replace(/^\s*\d+\.\s*/, '').slice(0,48);
   const points=document.createElement('span');
   points.className='attract-crt-points';
   points.textContent=(cells[1].textContent||'').trim();
   line.append(rank,player,points);
   fragment.append(line);
  });
  if(!fragment.childNodes.length){
   const blank=document.createElement('p');blank.className='attract-crt-empty';
   blank.textContent='AWAITING LIVE HALL OF LEGENDS SCORES';
   fragment.append(blank);
  }
  board.replaceChildren(fragment);
 }
 function refreshMedal(){
  const cards=Array.from(document.querySelectorAll('#medal-feed .medal-card'));
  const card=cards.length?cards[medalIndex++%cards.length]:null;
  const player=card?.querySelector('.medal-player')?.textContent?.trim();
  const game=card?.querySelector('.medal-game')?.textContent?.trim();
  const medal=card?.querySelector('.medal-label')?.textContent?.trim();
  if(medalPlayer)medalPlayer.textContent=player||'NEXT LEGEND WANTED';
  if(medalGame)medalGame.textContent=game||'BE THE NEXT PLAYER ON THE PODIUM';
  if(medalHeading)medalHeading.textContent=medal||'GOLD • SILVER • BRONZE';
 }
 function refreshPlayer(){
  const source=document.querySelector('#player-spotlight .player-stat-card');
  const name=document.getElementById('attract-player-name');
  const rank=document.getElementById('attract-player-rank');
  const stats=document.getElementById('attract-player-stats');
  const portrait=document.getElementById('attract-player-portrait');
  const sourcePortrait=source?.querySelector('.player-card-portrait');
  if(portrait){if(sourcePortrait){portrait.src=sourcePortrait.src;portrait.alt=sourcePortrait.alt;portrait.hidden=false;}else{portrait.hidden=true;portrait.removeAttribute('src');}}
  if(!name||!rank||!stats)return;
  name.textContent=source?.querySelector('h3')?.textContent||'AWAITING PLAYER DATA';
  rank.textContent=source?.querySelector('.player-stat-rank')?.textContent||'';
  stats.replaceChildren();
  source?.querySelectorAll('.player-stat-cell')?.forEach(cell=>{
    const item=document.createElement('div');item.className='attract-player-stat';
    const value=document.createElement('strong');value.textContent=cell.querySelector('strong')?.textContent||'';
    const label=document.createElement('span');label.textContent=cell.querySelector('span')?.textContent||'';
    item.append(value,label);stats.append(item);
  });
 }
 let trophyIndex=0;
 function refreshTrophy(){
  // Reuse the verified trophy collection already rendered by player cards.
  // Never display an unverified submission as an earned award.
  const source=document.querySelector('#player-spotlight .player-stat-card');
  const awards=Array.from(source?.querySelectorAll('.player-verified-trophies > div')||[]);
  const entry=awards.length?awards[trophyIndex++%awards.length]:null;
  const name=document.getElementById('attract-trophy-name');
  const player=document.getElementById('attract-trophy-player');
  const detail=document.getElementById('attract-trophy-detail');
  if(name)name.textContent=entry?.querySelector('strong')?.textContent||'NEXT TROPHY AWAITS';
  if(player)player.textContent=entry?(source?.querySelector('h3')?.textContent||'ARCADE LEGEND'):'YOUR NAME COULD BE HERE';
  if(detail)detail.textContent=entry?.querySelector('span')?.textContent||'EARN A VERIFIED ACHIEVEMENT';
 }
 const text=(selector)=>document.querySelector(selector)?.textContent?.trim()||'';
 function refreshChallenges(){
  const entries=[['attract-daily-live',text('#champion-spotlight .legend-detail')],['attract-thursday-live',text('#thursday-challenge-game')],['attract-monthly-live',text('#showcase-monthly .legend-headline')]];
  for(const [id,value] of entries){const el=document.getElementById(id);if(el)el.textContent=/LOADING|AWAITING/i.test(value)?'':value.slice(0,90);}
 }
 function podiumItem(rank,name,detail){
  const item=document.createElement('div');item.className='attract-podium-item';
  for(const [tag,copy] of [['span',rank],['strong',name],['small',detail]]){const node=document.createElement(tag);node.textContent=copy;item.append(node);}
  return item;
 }
 function refreshHunters(){
  const target=document.getElementById('attract-hunters');if(!target)return;
  const rows=[...document.querySelectorAll('#trophy-hunters-podium .trophy-hunters-podium-card')].slice(0,6);
  target.replaceChildren(...rows.map(row=>podiumItem(row.querySelector('.trophy-hunters-rank')?.textContent||'',row.querySelector('strong')?.textContent||'',row.querySelector('.trophy-hunters-points')?.textContent||row.querySelector('.trophy-hunters-count')?.textContent||'')));
  if(!rows.length)target.textContent='THE HUNT IS ON!';
 }
 let olympicsArchive=null,olympicsRequest=null,olympicsIndex=0;
 function renderOlympics(){
  const stage=document.getElementById('attract-olympics-podium'),title=document.getElementById('attract-olympics-title');
  if(!stage||!title||!olympicsArchive?.length)return;
  const event=olympicsArchive[olympicsIndex++%olympicsArchive.length];
  title.textContent=event.year+' • OFFICIAL OLYMPIC PODIUM';
  stage.replaceChildren(...[2,1,3].map(place=>{const p=event.participants.find(x=>x.place===place);return podiumItem(['🥇','🥈','🥉'][place-1],p.player.replace(/^historical:/,'').toUpperCase(),['GOLD','SILVER','BRONZE'][place-1]);}));
 }
 function refreshOlympics(){
  if(olympicsArchive){renderOlympics();return;}
  if(olympicsRequest)return;
  olympicsRequest=fetch('./arcade-olympics-history.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('archive');return r.json();}).then(data=>{
   if(data.schema_version!==1||!Array.isArray(data.events))throw Error('archive');
   olympicsArchive=data.events.filter(e=>Number.isInteger(e.year)&&Array.isArray(e.participants)&&[1,2,3].every(place=>e.participants.filter(p=>p.place===place&&typeof p.player==='string'&&p.player).length===1)).sort((a,b)=>b.year-a.year);
   if(!overlay.hidden&&overlay.dataset.attractMode==='olympics')renderOlympics();
  }).catch(()=>{}).finally(()=>{olympicsRequest=null;});
 }
 function showStage(){
  if(!stages.length||overlay.hidden)return;
  window.arcadeTriviaAttract?.hideReveal();
  if(overlay.dataset.attractMode==='moments')window.arcadeMomentsAttract?.leave();
  window.arcadeAttractLegends?.leave(overlay.dataset.attractMode);
  window.arcadeAttractRetro?.stop();
  let stage=null;
  try {
  // Continue the wanted sequence one poster per player; then resume the rotation.
  if(overlay.dataset.attractMode==='wanted'&&window.arcadeAttractExtras?.renderWanted())stage=stages.find(s=>s.dataset.attractStage==='wanted');
  // Skip an unavailable trivia stage without displaying a blank screen.
  // The closed-day feed is prepared asynchronously at attract start and refreshed
  // on subsequent cycles. Never read the active quiz or start an attempt.
  for(let i=0;!stage&&i<stages.length;i++){
   const candidate=stages[stageIndex++%stages.length];
   if(candidate.dataset.attractStage==='birthday'&&!window.arcadeBirthdaySpotlight?.renderAttract(STAGE_MS+1000))continue;
   if(candidate.dataset.attractStage==='trivia-yesterday'){
    void window.arcadeTriviaAttract?.prepare();
    if(!window.arcadeTriviaAttract?.render(TRIVIA_STAGE_MS+1000))continue;
   }
   if(candidate.dataset.attractStage==='fun-fact'&&!window.arcadeAttractExtras?.renderFact()){void window.arcadeAttractExtras?.prepareFacts();continue;}
   if(candidate.dataset.attractStage==='wanted'&&!window.arcadeAttractExtras?.renderWanted())continue;
   if(candidate.dataset.attractStage==='scumbag'&&!window.arcadeAttractExtras?.renderScumbag())continue;
   if(candidate.dataset.attractStage==='hero'&&!window.arcadeAttractExtras?.renderHero())continue;
   if(candidate.dataset.attractStage==='moments'&&!window.arcadeMomentsAttract?.render()){void window.arcadeMomentsAttract?.prepare();continue;}
   if(['guy-night','season-hunters','weekly-trivia','duel-results'].includes(candidate.dataset.attractStage)){
    void window.arcadeAttractLegends?.prepare();
    const method={'guy-night':'renderGuy','season-hunters':'renderSeason','weekly-trivia':'renderWeekly','duel-results':'renderDuel'}[candidate.dataset.attractStage];
    if(!window.arcadeAttractLegends?.[method]())continue;
   }
   stage=candidate;break;
  }
  if(!stage)return;
  if(stage.dataset.attractStage==='crt')refreshCRT();
  if(stage.dataset.attractStage==='medals')refreshMedal();
  if(stage.dataset.attractStage==='player')refreshPlayer();
  if(stage.dataset.attractStage==='trophy')refreshTrophy();
  if(stage.dataset.attractStage==='challenge')refreshChallenges();
  if(stage.dataset.attractStage==='hunters')refreshHunters();
  if(stage.dataset.attractStage==='olympics')refreshOlympics();
  for(const item of stages)item.hidden=item!==stage;
  overlay.dataset.attractMode=stage.dataset.attractStage;
  window.arcadeAttractRetro?.begin(stage.dataset.attractStage);
  if(['duel','wanted','scumbag','hero'].includes(stage.dataset.attractStage))void window.arcadeMomentsAttract?.prepare();
  // Prefetch the live badge projection during Duel Arena, not while users browse.
  if(stage.dataset.attractStage!=='wanted'&&stages[stageIndex%stages.length]?.dataset.attractStage==='wanted')void window.arcadeAttractExtras?.prepareWanted();
  } finally {
   if(!overlay.hidden){
    const duration={'trivia-yesterday':TRIVIA_STAGE_MS,'fun-fact':FACT_STAGE_MS,wanted:WANTED_STAGE_MS,scumbag:SCUMBAG_STAGE_MS,hero:HERO_STAGE_MS,moments:MOMENTS_STAGE_MS,'guy-night':LEGENDS_STAGE_MS,'season-hunters':LEGENDS_STAGE_MS,'weekly-trivia':LEGENDS_STAGE_MS,'duel-results':DUEL_RESULTS_MS,'neon-highway':RETRO_STAGE_MS,'cabinet-parade':RETRO_STAGE_MS,'pinball-frenzy':RETRO_STAGE_MS}[stage?.dataset.attractStage]||STAGE_MS;
    rotation=setTimeout(showStage,duration);
   }
  }
 }
 function stop(){
  clearTimeout(rotation);rotation=null;
  window.arcadeTriviaAttract?.clear();window.arcadeAttractRetro?.stop();
  window.arcadeAttractExtras?.clear();window.arcadeMomentsAttract?.clear();window.arcadeAttractLegends?.clear();
  if(overlay.hidden)return;
  overlay.hidden=true;
  if(priorFocus?.isConnected)priorFocus.focus({preventScroll:true});
 }
 function start(){
  if(!enabled||isBlocked()||!overlay.hidden)return;
  priorFocus=document.activeElement;
  stageIndex=0;medalIndex=0;trophyIndex=0;
  overlay.hidden=false;void window.arcadeTriviaAttract?.prepare();void window.arcadeAttractExtras?.prepareFacts();void window.arcadeAttractLegends?.prepare();showStage();
  exitButton?.focus({preventScroll:true});

 }
 function checkIdle(){
  if(!enabled||!overlay.hidden)return;
  if(isBlocked()){idleTimer=setTimeout(checkIdle,1000);return;}
  start();
 }
 function resetIdle(){
  clearTimeout(idleTimer);
  if(!overlay.hidden)return;
  if(enabled)idleTimer=setTimeout(checkIdle,IDLE_MS);
 }
 function exit(){stop();resetIdle();}
 window.addEventListener('arcade-attract-moments-cleared',()=>{if(!overlay.hidden&&overlay.dataset.attractMode==='moments'){clearTimeout(rotation);showStage();}});
 window.addEventListener('arcade-attract-weekly-invalidated',()=>{if(!overlay.hidden&&overlay.dataset.attractMode==='weekly-trivia'){clearTimeout(rotation);showStage();}});
 window.addEventListener('arcade-trophy-unlock-ready',()=>{if(!overlay.hidden)exit();});
 toggle.addEventListener('change',()=>{
  enabled=toggle.checked;
  try{localStorage.setItem(storageKey,String(enabled));}catch(_){}
  if(!enabled){clearTimeout(idleTimer);stop();}else resetIdle();
 });
 overlay.addEventListener('pointerdown',exit);
 document.addEventListener('keydown',event=>{
  if(!overlay.hidden){
   if(event.key!=='Tab'){event.preventDefault();exit();}
   return;
  }
  resetIdle();
 },{capture:true});
 // Only actual user input resets the clock; layout/automatic scrolling does not.
 ['pointerdown','touchstart','touchmove','wheel'].forEach(event=>
  document.addEventListener(event,e=>{if(e.isTrusted&&overlay.hidden)resetIdle();},{passive:true}));
 let lastPointer=null;
 document.addEventListener('pointermove',e=>{
  if(!e.isTrusted)return;
  const next=[e.clientX,e.clientY];
  if(lastPointer&&next[0]===lastPointer[0]&&next[1]===lastPointer[1])return;
  lastPointer=next;if(overlay.hidden)resetIdle();
 },{passive:true});
 window.addEventListener('arcade-guy-night-badges-changed',()=>{
  window.arcadeAttractExtras?.invalidateWanted();
  if(overlay.hidden)return;
  if(['wanted','scumbag','hero'].includes(overlay.dataset.attractMode)){clearTimeout(rotation);showStage();}
  else if(stages[stageIndex%stages.length]?.dataset.attractStage==='wanted')void window.arcadeAttractExtras?.prepareWanted();
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(idleTimer);stop();}
  else resetIdle();
 });
 resetIdle();
})();
