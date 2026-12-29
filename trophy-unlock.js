/* Personal trophy celebrations use the verified Player Pass, never chosen initials.
 * Acknowledgements are local to this installation; the source awards stay immutable. */
(()=>{
 'use strict';
 const DAY=86400000, STORAGE='arcade-trophy-unlocks-v1:', MAX_ID=180;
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
 dialog.id='arcade-trophy-unlock';dialog.setAttribute('aria-labelledby','arcade-unlock-title');
 dialog.innerHTML='<div class="arcade-unlock-card"><div class="arcade-unlock-stars" aria-hidden="true"></div><p class="arcade-unlock-banner">★ ACHIEVEMENT UNLOCKED ★</p><p class="arcade-unlock-player"></p><div class="arcade-unlock-icon" aria-hidden="true">🏆</div><p class="arcade-unlock-rarity"></p><h2 id="arcade-unlock-title"></h2><p class="arcade-unlock-description"></p><p class="arcade-unlock-context"></p><p class="arcade-unlock-points"></p><button class="arcade-unlock-continue" type="button">CONTINUE</button><p class="arcade-unlock-queue" aria-live="polite"></p></div>';
 document.body.append(dialog);
 const field=s=>dialog.querySelector(s);
 const button=field('button');
 let player='',generation=0,state=null,pending=[],current=null,preview=false,sounded=false,closing=false,lastFetch=0,loading=false,previousFocus=null;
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
 function blocked(){
  return [...document.querySelectorAll('dialog[open],[role="dialog"][aria-modal="true"]:not([hidden])')].some(el=>el!==dialog&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none');
 }
 function sound(event){
  if(!current||sounded||document.hidden)return;
  if(window.arcadeSoundsEnabled===false){sounded=true;return;}
  const a=current;
  const callback=event?.isTrusted?()=>{if(current===a)sounded=true}:undefined;
  if(window.arcadeUiSounds?.playTrophy?.(callback,callback?()=>current===a&&!sounded&&!document.hidden:undefined))sounded=true;
 }
 function details(a){
  const catalog=window.arcadePublicAchievementCatalog||{};
  let key=a.type||a.id;try{key=window.arcadeTrophyPoints?.trophyKey(a,catalog)||key}catch{}
  const meta=catalog[key]||{};
  return {emoji:meta.emoji||'🏆',rarity:meta.rarity||'common',points:meta.points,
   description:meta.secret?'A secret Hall of Legends achievement.':meta.description||'Your trophy has been added to the Hall of Legends.',
   platinum:key==='divine_platinum'||key==='trivia_year_platinum'};
 }
 function updateQueue(){
  field('.arcade-unlock-queue').textContent=preview?'TEST LAB • SAMPLE ONLY':pending.length?pending.length+' more '+(pending.length===1?'trophy':'trophies')+' waiting':'Added to your trophy collection';
  button.textContent=!preview&&pending.length?'NEXT TROPHY ➜':'CONTINUE';
 }
 function render(a,isPreview=false){
  current=a;preview=isPreview;sounded=false;closing=false;button.disabled=false;
  const d=isPreview?{emoji:'⚡',rarity:'epic',points:10,description:'Sample notification — no trophy is awarded.',platinum:false}:details(a);
  dialog.dataset.rarity=d.platinum?'platinum':d.rarity;
  field('.arcade-unlock-player').textContent=isPreview?'TEST PLAYER':player;
  field('.arcade-unlock-icon').textContent=d.emoji;
  field('.arcade-unlock-rarity').textContent=d.platinum?'DIVINE PLATINUM':d.rarity.toUpperCase()+' TROPHY';
  field('#arcade-unlock-title').textContent=a.name;
  field('.arcade-unlock-description').textContent=d.description;
  field('.arcade-unlock-context').textContent=[a.game,a.date].filter(Boolean).join(' • ');
  field('.arcade-unlock-points').textContent=Number.isFinite(d.points)?d.points+' TROPHY '+(d.points===1?'POINT':'POINTS'):'';
  updateQueue();
  if(!dialog.open){previousFocus=document.activeElement;try{dialog.showModal()}catch{current=null;preview=false;return;}}
  button.focus({preventScroll:true});sound();
 }
 function next(){
  if(document.hidden||current||!player||verified()!==player||!pending.length||blocked()||!window.arcadePublicAchievementCatalog)return;
  render(pending[0]);if(current){pending.shift();updateQueue();}
 }
 function close(){
  current=null;preview=false;sounded=false;closing=false;button.disabled=false;
  if(dialog.open)dialog.close();
  if(previousFocus?.isConnected)try{previousFocus.focus({preventScroll:true})}catch{}
  previousFocus=null;
 }
 function acknowledge(event){
  if(!current||closing)return;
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
 dialog.addEventListener('cancel',e=>{e.preventDefault();}); // Only an explicit acknowledgement marks seen.
 dialog.addEventListener('pointerdown',sound);
 dialog.addEventListener('keydown',sound);
 async function refresh(force=false){
  if(!player||verified()!==player||document.hidden||loading||(!force&&Date.now()-lastFetch<120000))return;
  loading=true;lastFetch=Date.now();const ticket=generation,handle=player;
  const tasks=[async()=>{const r=await window.arcadeReadFeed('verified-challenge-awards.json');if(!r.ok)throw Error();const d=await r.json();return d.schema_version===1&&Array.isArray(d.awards)?d.awards:[];}];
  // Match the live read-only gallery projections while its committed ledger catches up.
  tasks.push(async()=>{
   const response=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-social-awards?progress=1',{cache:'no-store',signal:AbortSignal.timeout(7000)});
   if(!response.ok)return [];const d=await response.json();
   return d.schema_version===1&&Array.isArray(d.awards)?d.awards.filter(a=>/^(social_(trash_talk|give_props):[A-Z0-9 ]{1,3}:(1|5|10|25|50|100)|secret_props_machine:[A-Z0-9 ]{1,3})$/.test(a?.id||'')):[];
  },async()=>{
   const response=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-easter-egg',{cache:'no-store',signal:AbortSignal.timeout(7000)});
   if(!response.ok)return [];const d=await response.json();
   return d.schema_version===1&&Array.isArray(d.claims)?d.claims.filter(c=>normalize(c?.player_initials)===handle).map(c=>({id:'easter_egg:'+handle,type:'easter_egg',name:'Easter Egg',player:handle,date:String(c.claimed_at||'').slice(0,10)})):[];
  });
  for(const fn of ['arcadeFetchDuelAwards','arcadeFetchFightClubAwards','arcadeFetchTriviaAwards','arcadeFetchGuyNightAwards','arcadeFetchPrivateAwards'])
   if(typeof window[fn]==='function')tasks.push(()=>window[fn](handle));
  try{
   const results=await Promise.allSettled(tasks.map(async fn=>{
    let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Award source timed out')),10000);})]);}
    finally{clearTimeout(timer);}
   }));
   if(ticket!==generation||verified()!==handle)return;
   const rows=results.flatMap(r=>r.status==='fulfilled'&&Array.isArray(r.value)?r.value:[]);
   const merged=new Map(pending.map(a=>[a.id,a]));
   for(const a of collect(rows,handle,state.floor,state.seen))if(a.id!==current?.id)merged.set(a.id,a);
   pending=[...merged.values()].sort((a,b)=>a.unlockTime-b.unlockTime||a.id.localeCompare(b.id));if(current)updateQueue();next();
  }finally{if(ticket===generation)loading=false;}
 }
 function reset(){
  generation++;player='';state=null;pending=[];loading=false;lastFetch=0;if(!preview)close();
 }
 function restore(){
  const handle=verified();if(!handle)return;
  if(player!==handle){reset();player=handle;state=getState(handle);persist();}
  void refresh(true);
 }
 window.addEventListener('arcade-player-pass-verification-started',reset);
 window.addEventListener('arcade-player-pass-activated',restore);
 window.addEventListener('arcade-trophy-catalog-ready',()=>{next();void refresh();});
 for(const e of ['arcade-trivia-awards-changed','arcade-guy-night-badges-changed'])window.addEventListener(e,()=>void refresh(true));
 window.addEventListener('pageshow',()=>{restore();next();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();next();sound();}});
 setInterval(()=>{if(!document.hidden){next();void refresh();}},1500);
 document.getElementById('arcade-trophy-unlock-preview')?.addEventListener('click',()=>{
  if(!current&&!blocked())render({id:'preview',name:'CHAMPION SLAYER',game:'Hall of Legends'},true);
 });
 restore();
})();
