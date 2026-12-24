/* Passive Attract Mode additions. Public roster and catalog only; no awards or mutations. */
(() => {
 'use strict';
 const portraitKeys=new Set('DON SPC VJG POD DAY GPS FO KAK RDG BGR MAB RPS SMS LEY BOB'.split(' '));
 const get=id=>document.getElementById(id);
 const MAX_WANTED_AGE=180000;
 let facts=null,factIndex=0,factRequest=null,factController=null,factGeneration=0;
 let wanted=[],wantedIndex=0,wantedAt=0,wantedRequest=null,wantedGeneration=0,portraitGeneration=0;
 async function readJSON(path,signal){
  const r=await fetch(path,{cache:'no-store',signal});
  if(!r.ok)throw Error('Attract content unavailable');
  return r.json();
 }
 function prepareFacts(){
  if(facts!==null)return Promise.resolve(facts);
  if(factRequest)return factRequest;
  const token=++factGeneration,controller=new AbortController();
  factController=controller;
  const timeout=setTimeout(()=>controller.abort(),6000);
  factRequest=Promise.all([
   readJSON('./attract-fun-facts.json',controller.signal),
   readJSON('./iscored-game-tags.json',controller.signal)
  ]).then(([catalog,inventory])=>{
   if(token!==factGeneration)return [];
   if(catalog.schema_version!==1||inventory.schema_version!==1||!Array.isArray(catalog.facts)||!Array.isArray(inventory.active_ids))throw Error('Invalid catalog');
   const active=new Set(inventory.active_ids.map(String));
   const seen=new Set();
   facts=catalog.facts.filter(f=>{
    if(!f||typeof f.game_id!=='string'||!active.has(f.game_id)||inventory.games?.[f.game_id]?.category!=='Arcade'||seen.has(f.game_id))return false;
    if(!['game','fact','source'].every(k=>typeof f[k]==='string'&&f[k].trim())||f.game.length>80||f.fact.length>260||f.source.length>100)return false;
    seen.add(f.game_id);return true;
   });
   return facts;
  }).catch(()=>[]).finally(()=>{
   clearTimeout(timeout);
   if(token===factGeneration){factRequest=null;factController=null;}
  });
  return factRequest;
 }
 function renderFact(){
  if(!facts?.length)return false;
  const title=get('attract-fact-game'),body=get('attract-fact-copy'),source=get('attract-fact-source'),marquee=get('attract-fact-marquee');
  if(!title||!body||!source||!marquee)return false;
  const fact=facts[factIndex++%facts.length];
  title.textContent=fact.game;
  body.textContent=fact.fact;
  source.textContent=fact.source;
  marquee.replaceChildren();
  window.arcadeShowGameMarquee?.(marquee,fact.game_id,fact.game,'attract-fact-logo');
  return true;
 }
 function invalidateWanted(){
  ++wantedGeneration;wantedRequest=null;wanted=[];wantedIndex=0;wantedAt=0;
  ++portraitGeneration;
  const name=get('attract-wanted-name'),portrait=get('attract-wanted-portrait'),fallback=get('attract-wanted-fallback');
  if(name)name.textContent='';
  if(portrait){portrait.hidden=true;portrait.removeAttribute('src');portrait.alt='';}
  if(fallback)fallback.hidden=false;
 }
 function prepareWanted(){
  if(wantedRequest)return wantedRequest;
  invalidateWanted();
  // Reuse the same public, read-only badge projection as player profiles.
  // A failed/slow lookup yields no posters, never a stale list or guessed badge.
  const token=wantedGeneration;
  let timeout;
  const limit=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Badge lookup timed out')),6000);});
  wantedRequest=Promise.race([Promise.resolve().then(()=>{
   if(typeof window.readGuyNightBadges!=='function')throw Error('Badge reader unavailable');
   return window.readGuyNightBadges();
  }),limit]).then(rows=>{
   if(token!==wantedGeneration||!Array.isArray(rows))return [];
   wanted=[...new Set(rows.filter(r=>r?.badge==='missing'&&r.active===true&&typeof r.player==='string')
    .map(r=>r.player.trim().toUpperCase()).filter(p=>/^[A-Z0-9 ]{1,24}$/.test(p)))].sort();
   wantedAt=Date.now();
   return wanted;
  }).catch(()=>[]).finally(()=>{
   clearTimeout(timeout);
   if(token===wantedGeneration)wantedRequest=null;
  });
  return wantedRequest;
 }
 function renderWanted(){
  if(!wantedAt||Date.now()-wantedAt>MAX_WANTED_AGE||wantedIndex>=wanted.length)return false;
  const name=get('attract-wanted-name'),portrait=get('attract-wanted-portrait'),fallback=get('attract-wanted-fallback'),badge=get('attract-wanted-badge');
  if(!name||!portrait||!fallback||!badge)return false;
  const player=wanted[wantedIndex++],token=++portraitGeneration;
  name.textContent=player;
  badge.replaceChildren();
  if(typeof window.renderBadgeIcon==='function')window.renderBadgeIcon(badge,'missing','🥛',44);
  else badge.textContent='🥛';
  portrait.hidden=true;portrait.removeAttribute('src');portrait.alt='';fallback.hidden=false;
  // Use the very same authorized pixel portraits as the player cards.
  // Unknown or unavailable portraits use a neutral question-mark silhouette.
  if(portraitKeys.has(player)){
   const image=new Image();
   image.onload=()=>{
    if(token!==portraitGeneration)return;
    portrait.src=image.src;portrait.alt='Pixel-art portrait of '+player;
    portrait.hidden=false;fallback.hidden=true;
   };
   image.src='player-portraits/'+player+'.png';
  }
  return true;
 }
 function clear(){
  ++factGeneration;factController?.abort();factController=null;factRequest=null;facts=null;
  invalidateWanted();
 }
 window.arcadeAttractExtras=Object.freeze({prepareFacts,renderFact,prepareWanted,renderWanted,invalidateWanted,clear});
})();
