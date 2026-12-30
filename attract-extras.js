/* Passive Attract Mode additions. Public roster and catalog only; no awards or mutations. */
(() => {
 'use strict';
 const portraitKeys=new Set('DON SPC VJG POD DAY GPS FO KAK RDG BGR MAB RPS SMS LEY BOB'.split(' '));
 const get=id=>document.getElementById(id);
 const MAX_WANTED_AGE=180000;
 let facts=null,factIndex=0,factRequest=null,factController=null,factGeneration=0;
 let wanted=[],wantedIndex=0,scumbag=null,hero=null,wantedAt=0,wantedRequest=null,wantedGeneration=0,portraitGeneration=0;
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
  ++wantedGeneration;wantedRequest=null;wanted=[];wantedIndex=0;scumbag=null;hero=null;wantedAt=0;
  ++portraitGeneration;
  for(const prefix of ['wanted','scumbag','hero']){
   const name=get('attract-'+prefix+'-name'),portrait=get('attract-'+prefix+'-portrait'),fallback=get('attract-'+prefix+'-fallback');
   if(name)name.textContent='';
   if(portrait){portrait.hidden=true;portrait.removeAttribute('src');portrait.alt='';}
   if(fallback)fallback.hidden=false;
  }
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
   const activePlayers=badge=>[...new Set(rows.filter(r=>r?.badge===badge&&r.active===true&&typeof r.player==='string')
    .map(r=>r.player.trim().toUpperCase()).filter(p=>/^[A-Z0-9 ]{1,24}$/.test(p)))].sort();
   wanted=activePlayers('missing');
   const singleHolder=badge=>{
    const holders=activePlayers(badge);
    // Operator-issued titles have one active holder. Do not pick arbitrarily if the projection is inconsistent.
    return holders.length===1?holders[0]:null;
   };
   scumbag=singleHolder('scumbag');
   hero=singleHolder('hero');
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
  return renderReputation('wanted',wanted[wantedIndex++],'missing','🥛');
 }
 function renderScumbag(){
  if(!wantedAt||Date.now()-wantedAt>MAX_WANTED_AGE||!scumbag)return false;
  return renderReputation('scumbag',scumbag,'scumbag','🗑️');
 }
 function renderHero(){
  if(!wantedAt||Date.now()-wantedAt>MAX_WANTED_AGE||!hero)return false;
  return renderReputation('hero',hero,'hero','🦸');
 }
 function renderReputation(prefix,player,badgeKey,emoji){
  const name=get('attract-'+prefix+'-name'),portrait=get('attract-'+prefix+'-portrait'),fallback=get('attract-'+prefix+'-fallback'),badge=get('attract-'+prefix+'-badge');
  if(!name||!portrait||!fallback||!badge)return false;
  const token=++portraitGeneration;
  name.textContent=player;
  badge.replaceChildren();
  if(typeof window.renderBadgeIcon==='function')window.renderBadgeIcon(badge,badgeKey,emoji,44);
  else badge.textContent=emoji;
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
 window.arcadeAttractExtras=Object.freeze({prepareFacts,renderFact,cabinetGames:()=>Array.isArray(facts)?facts.map(f=>({id:f.game_id,name:f.game})):[],prepareWanted,renderWanted,renderScumbag,renderHero,invalidateWanted,clear});
})();
