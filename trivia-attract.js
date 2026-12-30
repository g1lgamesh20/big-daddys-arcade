/* Seven completed Eastern trivia days. In-memory, read-only, no real attempts. */
(()=>{
 'use strict';
 const URL='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/trivia-yesterday?range=week';
 const KEY='sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi';
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 function easternDay(now=Date.now(),daysAgo=0){
  const parts=Object.fromEntries(fmt.formatToParts(new Date(now)).map(p=>[p.type,p.value]));
  return new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day))-daysAgo*86400000).toISOString().slice(0,10);
 }
 function validEntry(entry,now){
  if(!entry||typeof entry.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(entry.day)||entry.day<easternDay(now,7)||entry.day>=easternDay(now))return false;
  if(!Array.from({length:7},(_,i)=>easternDay(now,i+1)).includes(entry.day))return false;
  return ['prompt','answer','fact'].every(k=>typeof entry[k]==='string'&&entry[k].trim().length>0&&entry[k].length<=(k==='prompt'?280:k==='answer'?100:600));
 }
 function valid(data,now=Date.now(),minimum=0){
  if(!data||data.state!=='closed_week'||!Array.isArray(data.items)||data.items.length<1||data.items.length>7)return false;
  const expires=Date.parse(data.valid_until);
  if(!Number.isFinite(expires)||expires-now<=minimum||easternDay(expires-1)!==easternDay(now)||easternDay(expires)!==easternDay(now,-1))return false;
  return data.items.every(item=>validEntry(item,now))&&new Set(data.items.map(item=>item.day)).size===data.items.length;
 }
 let lastDay=null; // Remember only the last replay date across idle sessions.
 let data=null,requestedAt=0,pending=null,generation=0,controller=null,revealTimer=null;
 const GUESS_MS=15000;
 function hideReveal(){
  if(revealTimer!==null)clearTimeout(revealTimer);revealTimer=null;
  for(const id of ['attract-trivia-answer','attract-trivia-fact']){const node=document.getElementById(id);if(node)node.textContent='';}
  for(const id of ['attract-trivia-answer-box','attract-trivia-fact-box','attract-trivia-guess']){const node=document.getElementById(id);if(node)node.hidden=true;}
 }
 function clear(){
  hideReveal();
  ++generation;data=null;requestedAt=0;controller?.abort();controller=null;pending=null;
  for(const id of ['attract-trivia-day','attract-trivia-question','attract-trivia-answer','attract-trivia-fact']){
   const node=document.getElementById(id);if(node)node.textContent='';
  }
 }
 function prepare(){
  if(data&&!valid(data)){data=null;requestedAt=0;}
  if(pending)return pending;
  if(requestedAt&&Date.now()-requestedAt<(data?10*60*1000:60000))return Promise.resolve(data);
  const id=++generation;requestedAt=Date.now();controller=new AbortController();
  const requestController=controller;
  const timeout=setTimeout(()=>requestController.abort(),5000);
  pending=(async()=>{
   try{
    const response=await fetch(URL,{method:'GET',headers:{apikey:KEY},cache:'no-store',signal:requestController.signal});
    if(!response.ok)throw Error('Trivia unavailable');
    const result=await response.json();
    if(id===generation)data=valid(result)?result:null;
   }catch{if(id===generation)data=null;}
   finally{clearTimeout(timeout);if(id===generation){pending=null;controller=null;}}
   return id===generation?data:null;
  })();
  return pending;
 }
 function render(minimum=0){
  hideReveal();
  if(!valid(data,Date.now(),Math.max(minimum,GUESS_MS))){data=null;return false;}
  const batch=data;
  const items=batch.items.slice().sort((a,b)=>b.day.localeCompare(a.day));
  const previous=items.findIndex(item=>item.day===lastDay);
  const round=items[(previous+1)%items.length];
  const fields={'attract-trivia-day':round.day,'attract-trivia-question':round.prompt};
  for(const [id,copy] of Object.entries(fields)){const node=document.getElementById(id);if(!node)return false;node.textContent=copy;}
  const guess=document.getElementById('attract-trivia-guess');
  const answerBox=document.getElementById('attract-trivia-answer-box');
  const factBox=document.getElementById('attract-trivia-fact-box');
  const answer=document.getElementById('attract-trivia-answer');
  const fact=document.getElementById('attract-trivia-fact');
  if(!guess||!answerBox||!factBox||!answer||!fact)return false;
  const stage=document.querySelector('[data-attract-stage="trivia-yesterday"]');
  stage?.classList.toggle('attract-trivia-long',round.prompt.length+round.answer.length+round.fact.length>480);
  lastDay=round.day;
  guess.hidden=false;
  // The historical answer is intentionally absent from the DOM while viewers guess.
  revealTimer=setTimeout(()=>{
   revealTimer=null;
   if(!valid(batch)||!validEntry(round,Date.now())){hideReveal();return;}
   answer.textContent=round.answer;fact.textContent=round.fact;
   guess.hidden=true;answerBox.hidden=false;factBox.hidden=false;
  },GUESS_MS);
  return true;
 }
 window.arcadeTriviaAttract=Object.freeze({prepare,render,clear,hideReveal});
})();
