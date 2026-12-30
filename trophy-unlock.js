/* Personal trophy celebrations use the verified Player Pass, never chosen initials.
 * Acknowledgements are local to this installation; the source awards stay immutable. */
(()=>{
 'use strict';
 const DAY=86400000, STORAGE='arcade-trophy-unlocks-v1:', MAX_ID=180, FAST_POLL=30000, FULL_POLL=120000;
 const normalize=s=>String(s||'').trim().toUpperCase();
 function collect(rows,player,floor,seen,now=Date.now()){
  const unique=new Map();
  for(const a of rows){
   if(!a||normalize(a.player)!==player||a.historical_backfill===true||a.type==='gotm_champion'||
      typeof a.id!=='string'||!a.id||a.id.length>MAX_ID||seen.has(a.id)||typeof a.name!=='string'||!a.name.trim())continue;
   const date=typeof a.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)?Date.parse(a.date+'T12:00:00Z'):NaN;
   const time=Date.parse(a.verified_at||'')||date;
   // Date-only official event records may use today's Eastern calendar date.
   if(!Number.isFinite(time)||time<floor||time>now+(a.verified_at?60000:DAY))continue;
   // Do not mistake centuries-old or intentionally backfilled earned dates for new unlocks.
   if(!a.verified_at&&!Number.isFinite(date))continue;
   if(!unique.has(a.id))unique.set(a.id,{...a,unlockTime:time});
  }
  return [...unique.values()].sort((a,b)=>a.unlockTime-b.unlockTime||a.id.localeCompare(b.id));
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={collect};
 if(typeof document==='undefined')return;
 const dialog=document.createElement('dialog');
 dialog.id='arcade-trophy-unlock';dialog.setAttribute('closedby','none');dialog.setAttribute('aria-labelledby','arcade-unlock-title');
 dialog.innerHTML='<div class="arcade-unlock-card"><div class="arcade-unlock-stars" aria-hidden="true"></div><p class="arcade-unlock-banner">★ ACHIEVEMENT UNLOCKED ★</p><p class="arcade-unlock-player"></p><div class="arcade-unlock-icon" aria-hidden="true">🏆</div><p class="arcade-unlock-rarity"></p><h2 id="arcade-unlock-title"></h2><p class="arcade-unlock-description"></p><p class="arcade-unlock-context"></p><p class="arcade-unlock-points"></p><button class="arcade-unlock-continue" type="button">CONTINUE</button><p class="arcade-unlock-queue" aria-live="polite"></p><p class="arcade-unlock-checking" hidden role="status">Checking Player Pass…</p></div>';
 document.body.append(dialog);
 const field=s=>dialog.querySelector(s);
 const button=field('button');
 let player='',generation=0,state=null,pending=[],current=null,preview=false,sounded=false,closing=false,lastFetch=0,lastFullFetch=0,loading=false,trailing=false,trailingFull=false,signalTimer=null,previousFocus=null;
 let checking=false,readyAt=0,readyTimer=null;
 const memory=new Map();
 function getState(handle){
  if(memory.has(handle))return memory.get(handle);
  let saved;try{saved=JSON.parse(localStorage.getItem(STORAGE+handle)||'null')}catch{}
  const now=Date.now(),floor=Number.isFinite(saved?.floor)&&saved.floor<=now? saved.floor:now-7*DAY;
  const result={floor,seen:new Set(Array.isArray(saved?.seen)?saved.seen.filter(x=>typeof x==='string'):[])};
  memory.set(handle,result);return result;
 }
 function persist(){
  if(!player||!state)return;
  try{localStorage.setItem(STORAGE+player,JSON.stringify({floor:state.floor,seen:[...state.seen]}))}catch{}
 }
 function verified(){
  const pass=window.__arcadeVerifiedPlayerPass;
  return pass?.source==='verified_session_restore'&&/^[A-Z0-9 ]{1,3}$/.test(normalize(pass.player))?normalize(pass.player):'';
 }
 // A celebration may sit above read-only pages/results, but must not
 // disrupt a timed quiz, score entry, editing form, or another live modal.
 const readOnly=new Set(['arcade-attract','achievement-showcase-dialog','trophy-hunters-dialog','player-dialog','leaders-dialog','legends-inbox-trophy-dialog','olympic-hof-dialog','guy-night-rankings-dialog']);
 function blocked(){
  const active=document.activeElement;
  if(active?.matches?.('textarea,input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=reset]),[contenteditable=true]')&&!active.disabled&&!active.readOnly)return true;
  return [...document.querySelectorAll('dialog[open],[role="dialog"][aria-modal="true"]:not([hidden])')].some(el=>{
   if(el===dialog||readOnly.has(el.id))return false;
   if(el.matches('.trivia-dialog')&&el.dataset.triviaState==='finished')return false;
   return el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
  });
 }
 function sound(event){
  if(!current||sounded||document.hidden||(!preview&&(checking||verified()!==player)))return;
  if(window.arcadeSoundsEnabled===false){sounded=true;return;}
  const a=current;
  const callback=event?.isTrusted?()=>{if(current===a)sounded=true}:undefined;
  if(window.arcadeUiSounds?.playTrophy?.(callback,callback?()=>current===a&&!sounded&&!document.hidden&&(preview||(!checking&&verified()===player)):undefined))sounded=true;
 }
 function details(a){
  const catalog=window.arcadePublicAchievementCatalog||{};
  let key=a.type||a.id;try{key=window.arcadeTrophyPoints?.trophyKey(a,catalog)||key}catch{}
  const meta=catalog[key]||{};
  return {emoji:meta.emoji||'🏆',rarity:meta.rarity||'common',points:meta.points,
   name:key==='trivia_year_platinum'?(meta.name||'The Trivia Immortal'):a.name,description:meta.secret?'A secret Hall of Legends achievement.':meta.description||'Your trophy has been added to the Hall of Legends.',
   platinum:key==='divine_platinum'};
 }
 function updateQueue(){
  field('.arcade-unlock-queue').textContent=preview?'TEST LAB • SAMPLE ONLY':pending.length?pending.length+' more '+(pending.length===1?'trophy':'trophies')+' waiting':'Added to your trophy collection';
  button.textContent=!preview&&pending.length?'NEXT TROPHY ➜':'CONTINUE';
 }
 function updateContinue(){
  clearTimeout(readyTimer);readyTimer=null;
  const allowed=Boolean(current&&!closing&&(preview||(!checking&&verified()===player)));
  const remaining=readyAt-performance.now();
  button.disabled=!allowed||remaining>0;
  if(allowed&&remaining>0)readyTimer=setTimeout(updateContinue,remaining+10);
 }
 function maintain(){
  if(!current||dialog.open||closing||document.hidden||(!preview&&(checking||verified()!==player))||blocked())return;
  try{dialog.showModal();updateContinue();}catch{}
 }
 function render(a,isPreview=false){
  current=a;preview=isPreview;sounded=false;closing=false;readyAt=performance.now()+900;updateContinue();
  const d=isPreview?{emoji:'⚡',rarity:'epic',points:10,description:'Sample notification — no trophy is awarded.',platinum:false}:details(a);
  dialog.dataset.rarity=d.platinum?'platinum':d.rarity;
  field('.arcade-unlock-player').textContent=isPreview?'TEST PLAYER':player;
  field('.arcade-unlock-icon').textContent=d.emoji;
  field('.arcade-unlock-rarity').textContent=d.platinum?'DIVINE PLATINUM':d.rarity==='divine'?'DIVINE ARTIFACT':d.rarity.toUpperCase()+' TROPHY';
  field('#arcade-unlock-title').textContent=d.name||a.name;
  field('.arcade-unlock-description').textContent=d.description;
  field('.arcade-unlock-context').textContent=[a.game,a.date].filter(Boolean).join(' • ');
  field('.arcade-unlock-points').textContent=Number.isFinite(d.points)?d.points+' TROPHY '+(d.points===1?'POINT':'POINTS'):'';
  updateQueue();
  if(!dialog.open){previousFocus=document.activeElement;try{dialog.showModal()}catch{current=null;preview=false;return;}}
  dialog.focus({preventScroll:true});sound();
 }
 function next(){
  if(document.hidden||current||checking||!player||verified()!==player||!pending.length||blocked())return;
  // Attract Mode is a passive screensaver, not an interactive dialog.
  // Exit through its own cleanup, leaving the user at the home screen.
  window.dispatchEvent(new Event('arcade-trophy-unlock-ready'));
  render(pending[0]);if(current){pending.shift();updateQueue();}
 }
 function close(){
  current=null;preview=false;sounded=false;closing=false;clearTimeout(readyTimer);readyTimer=null;button.disabled=true;
  if(dialog.open)dialog.close();
  if(previousFocus?.isConnected)try{previousFocus.focus({preventScroll:true})}catch{}
  previousFocus=null;
 }
 function acknowledge(event){
  if(!current||closing||!event.isTrusted||!dialog.open||button.disabled||performance.now()<readyAt||(!preview&&(checking||verified()!==player)))return;
  const a=current;closing=true;
  sound(event);
  if(!preview&&player&&state&&verified()===player){state.seen.add(current.id);persist();}
  const finish=()=>{if(current===a){close();setTimeout(next,120);}};
  // Some phones only release the audio context after the first trusted click.
  // Give that unlock time to resolve before advancing from the current trophy.
  if(!sounded&&window.arcadeSoundsEnabled!==false){button.disabled=true;setTimeout(finish,450);}
  else finish();
 }
 button.addEventListener('click',acknowledge);
 dialog.addEventListener('close',()=>{if(current&&!closing)setTimeout(maintain,0);});
 dialog.addEventListener('cancel',e=>{e.preventDefault();}); // Only an explicit acknowledgement marks seen.
 dialog.addEventListener('pointerdown',sound);
 dialog.addEventListener('keydown',sound);
 function acceptRows(rows,ticket,handle){
  if(checking||ticket!==generation||verified()!==handle||!state||!Array.isArray(rows))return;
  const merged=new Map(pending.filter(a=>!state.seen.has(a.id)).map(a=>[a.id,a]));
  for(const a of collect(rows,handle,state.floor,state.seen))if(a.id!==current?.id)merged.set(a.id,a);
  pending=[...merged.values()].sort((a,b)=>a.unlockTime-b.unlockTime||a.id.localeCompare(b.id));
  if(current)updateQueue();next();
 }
 async function refresh(force=false,full=false){
  if(checking||!player||verified()!==player||document.hidden)return;
  if(loading){if(force){trailing=true;trailingFull||=full;}return;}
  const now=Date.now();
  if(!force&&now-lastFetch<FAST_POLL)return;
  loading=true;lastFetch=now;const ticket=generation,handle=player;
  const tasks=[async()=>{const r=await window.arcadeReadFeed('verified-challenge-awards.json');if(!r.ok)throw Error();const d=await r.json();return d.schema_version===1&&Array.isArray(d.awards)?d.awards:[];}];
  // Fast pass covers the personal push sources; broader gallery feeds stay
  // on a two-minute cadence so the foreground check does not hammer them.
  for(const fn of ['arcadeFetchDuelAwards','arcadeFetchTriviaAwards','arcadeFetchGuyNightAwards'])
   if(typeof window[fn]==='function')tasks.push(()=>window[fn](handle));
  if(full||now-lastFullFetch>=FULL_POLL){
   lastFullFetch=now;
   for(const fn of ['arcadeFetchFightClubAwards','arcadeFetchPrivateAwards'])
    if(typeof window[fn]==='function')tasks.push(()=>window[fn](handle));
   tasks.push(async()=>{
    const response=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-social-awards?progress=1',{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!response.ok)return [];const d=await response.json();
    return d.schema_version===1&&Array.isArray(d.awards)?d.awards.filter(a=>/^(social_(trash_talk|give_props):[A-Z0-9 ]{1,3}:(1|5|10|25|50|100)|secret_props_machine:[A-Z0-9 ]{1,3}|moments_submission:[A-Z0-9 ]{1,3}:(1|5|15|30|60))$/.test(a?.id||'')):[];
   },async()=>{
    const response=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-easter-egg',{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!response.ok)return [];const d=await response.json();
    return d.schema_version===1&&Array.isArray(d.claims)?d.claims.filter(c=>normalize(c?.player_initials)===handle).map(c=>({id:'easter_egg:'+handle,type:'easter_egg',name:'Easter Egg',player:handle,date:String(c.claimed_at||'').slice(0,10)})):[];
   });
  }
  try{
   // Each valid response can enqueue immediately: a slow remote feed cannot
   // hide a newly verified trophy for ten seconds. Never trust push contents.
   await Promise.allSettled(tasks.map(async fn=>{
    let timer;try{
     const rows=await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Award source timed out')),10000);})]);
     acceptRows(rows,ticket,handle);
    }finally{clearTimeout(timer);}
   }));
  }finally{
   if(ticket===generation){
    loading=false;
    if(trailing){const all=trailingFull;trailing=trailingFull=false;void refresh(true,all);}
   }
  }
 }
 function checkIdentity(event){
  // A recheck is not an acknowledgement. Keep the current trophy and
  // queue; disable Continue until the server confirms the same player.
  checking=true;generation++;loading=false;trailing=trailingFull=false;
  clearTimeout(signalTimer);signalTimer=null;
  if(current&&!preview){
   dialog.dataset.identityCheck=event.detail?.sameSession?'same':'unknown';
   field('.arcade-unlock-checking').hidden=event.detail?.sameSession===true;
  }
  updateContinue();
 }
 function clearIdentityCheck(){
  checking=false;delete dialog.dataset.identityCheck;
  field('.arcade-unlock-checking').hidden=true;updateContinue();
 }
 function reset(){
  clearIdentityCheck();
  generation++;player='';state=null;pending=[];loading=false;trailing=trailingFull=false;lastFetch=lastFullFetch=0;
  clearTimeout(signalTimer);signalTimer=null;if(!preview)close();
 }
 function restore(){
  const handle=verified();if(!handle)return;
  if(player!==handle){reset();player=handle;state=getState(handle);persist();}
  clearIdentityCheck();maintain();
  void refresh(true,true);
 }
 function wake(full=false){
  // Debounce simultaneous provider messages and local quiz events.
  if(document.hidden)return;
  if(signalTimer!==null){trailingFull||=full;return;}
  signalTimer=setTimeout(()=>{
   signalTimer=null;const all=full||trailingFull;trailingFull=false;
   window.arcadeInvalidateTriviaAwards?.();
   void refresh(true,all);next();
  },100);
 }
 window.addEventListener('arcade-player-pass-verification-started',checkIdentity);
 window.addEventListener('arcade-player-pass-verification-failed',reset);
 window.addEventListener('arcade-player-pass-activated',restore);
 window.addEventListener('arcade-trophy-catalog-ready',()=>{next();void refresh();});
 for(const e of ['arcade-trivia-awards-changed','arcade-guy-night-badges-changed'])window.addEventListener(e,()=>wake());
 window.addEventListener('arcade-easter-egg-discovered',()=>wake(true));
 window.addEventListener('arcade-moments-trophies-changed',()=>wake(true));
 // Receipt is just a refresh hint. No raw notification payload, recipient,
 // award name or ID is ever used to authorize or manufacture a celebration.
 navigator.serviceWorker?.addEventListener('message',event=>{
  if(event.data?.type==='arcade-notification-received')wake();
 });
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#achievements'))wake();});
 window.addEventListener('pageshow',()=>{if(verified()!==player)restore();else wake(true);next();});
 window.addEventListener('focus',()=>{if(verified()!==player)restore();else if(Date.now()-lastFetch>=5000)wake();next();sound();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(verified()!==player)restore();else wake(true);next();sound();}});
 // A gesture anywhere in the app also gives iOS/Android an opportunity to
 // release the audio context. No sound until a real pending trophy exists.
 for(const e of ['pointerdown','touchend','click','keydown'])document.addEventListener(e,event=>{if(current)sound(event);},{capture:true,passive:true});
 setInterval(()=>{if(!document.hidden){maintain();next();void refresh();}},1000);
 document.getElementById('arcade-trophy-unlock-preview')?.addEventListener('click',()=>{
  if(!current&&!blocked())render({id:'preview',name:'CHAMPION SLAYER',game:'Hall of Legends'},true);
 });
 restore();
})();
