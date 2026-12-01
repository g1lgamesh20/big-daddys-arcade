/* Easter Egg discovery — verified Player Pass identity; original Test Lab unlock unchanged. */
(() => {
 'use strict';
 const endpoint='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-easter-egg';
 const url='https://jrqzwlowxofnyqpmjgkg.supabase.co';
 const key='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
 const invader=document.getElementById('arcade-secret-invader');
 if(!invader)return;
 const mask=document.createElement('div');
 mask.id='arcade-egg-backdrop';mask.hidden=true;
 mask.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="arcade-egg-title" class="arcade-egg-panel"><div class="arcade-egg-icon" aria-hidden="true">🥚✨</div><h2 id="arcade-egg-title">SECRET DISCOVERED!</h2><p>It\'s a Secret to Everybody.</p><form id="arcade-egg-form"><p id="arcade-egg-identity">Checking Player Pass…</p><button type="submit" disabled>🏆 CLAIM EASTER EGG</button></form><p id="arcade-egg-feedback" role="status" aria-live="polite"></p><button type="button" id="arcade-egg-close">CONTINUE TO TEST LAB ▶</button></section>';
 document.body.append(mask);
 const form=mask.querySelector('#arcade-egg-form');
 const identity=mask.querySelector('#arcade-egg-identity');
 const feedback=mask.querySelector('#arcade-egg-feedback');
 const close=mask.querySelector('#arcade-egg-close');
 const submit=form.querySelector('button');
 let authClient=null,launchId=0;
 const dismiss=()=>{++launchId;mask.hidden=true;feedback.textContent='';submit.disabled=true};
 close.addEventListener('click',dismiss);
 mask.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();dismiss()}});
 async function getClient(){
   if(!authClient){
     const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2');
     authClient=createClient(url,key,{auth:{detectSessionInUrl:false,persistSession:true,autoRefreshToken:true,storageKey:'big-daddys-production-player-pass-session'}});
   }
   return authClient;
 }
 async function verifiedIdentity(){
   const client=await getClient();
   const {data:{session}}=await client.auth.getSession();
   if(!session?.access_token)return null;
   const {data:userData,error:userError}=await client.auth.getUser();
   if(userError||!userData?.user)return null;
   const {data,error}=await client.rpc('arcade_my_player_pass_role');
   if(error)return null;
   const role=Array.isArray(data)?data[0]:data;
   const player=String(role?.iscored_handle||'').trim().toUpperCase();
   return /^[A-Z0-9 ]{1,24}$/.test(player)?{player,token:session.access_token}:null;
 }
 let currentIdentity=null;
 window.addEventListener('arcade-easter-egg-discovered',async()=>{
   const id=++launchId;
   mask.hidden=false;form.hidden=false;submit.disabled=true;currentIdentity=null;
   identity.textContent='Checking Player Pass…';feedback.textContent='';
   try{
     const verified=await verifiedIdentity();
     if(id!==launchId)return;
     currentIdentity=verified;
     if(!verified){identity.textContent='Activate your Player Pass in the Arcade Control Panel to claim this trophy.';return;}
     identity.textContent='🏆 CLAIMING AS '+verified.player;
     submit.disabled=false;
   }catch(_){
     if(id===launchId)identity.textContent='Player Pass unavailable. Please try again later.';
   }
 });
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(!currentIdentity||submit.disabled)return;
   submit.disabled=true;feedback.textContent='SAVING YOUR TROPHY...';
   try{
     // Recheck before submission, including a potentially refreshed session.
     const verified=await verifiedIdentity();
     if(!verified||verified.player!==currentIdentity.player)throw Error('Player Pass session changed. Reopen the Easter Egg.');
     const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','apikey':key,'Authorization':'Bearer '+verified.token},body:JSON.stringify({}),signal:AbortSignal.timeout(12000)});
     const data=await response.json();
     if(!response.ok||!data.ok)throw Error(data.error||'Could not save the trophy.');
     const player=String(data.player||'').trim().toUpperCase();
     if(player!==verified.player)throw Error('Unexpected claim identity.');
     feedback.textContent=data.new_award?'🏆 ACHIEVEMENT UNLOCKED! EASTER EGG • '+player:'🏆 '+player+' ALREADY UNLOCKED THIS EASTER EGG!';
     form.hidden=true;
     window.dispatchEvent(new CustomEvent('arcade-easter-egg-earned',{detail:{player,claimed_at:data.claimed_at}}));
   }catch(err){feedback.textContent=err.message||'Connection problem. Please try again.';}
   finally{submit.disabled=false}
 });
})();