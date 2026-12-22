/* Shared home-page polling: no hidden-tab traffic, no overlapping poll for one task.
   Explicit refreshes coalesce, with one trailing pass for notifications/award changes. */
(function(root){
 'use strict';
 function visiblePoll(task,interval,doc=root.document){
  let timer=null,inFlight=null,pending=false,stopped=false,lastAttempt=0;
  const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
  const schedule=()=>{
   clear();
   if(stopped||doc.hidden||inFlight)return;
   timer=setTimeout(()=>{timer=null;void run();},interval);
  };
  function run(force=false){
   if(stopped)return Promise.resolve();
   if(doc.hidden){if(force)pending=true;return Promise.resolve();}
   if(inFlight){if(force)pending=true;return inFlight;}
   clear();pending=false;lastAttempt=Date.now();
   inFlight=Promise.resolve().then(()=>task()).catch(()=>{}).finally(()=>{
    inFlight=null;
    if(stopped||doc.hidden)return;
    if(pending){pending=false;void run();}else schedule();
   });
   return inFlight;
  }
  function foreground(){
   clear();
   if(stopped||doc.hidden)return;
   // Refresh on return unless just attempted (e.g. rapid tab switching).
   if(pending||Date.now()-lastAttempt>=10000||!lastAttempt)void run();
   else schedule();
  }
  doc.addEventListener('visibilitychange',foreground);
  const initial=run();
  return {initial,refresh:()=>run(true),stop(){stopped=true;clear();doc.removeEventListener('visibilitychange',foreground);}};
 }
 // Same public feed, same in-flight request. Each reader receives its own Response
 // and JSON, so an award consumer can append local records without mutating others.
 const inflight=new Map();
 function readFeed(path){
  if(!['medals.json','arcade-records.json','verified-challenge-awards.json','legends.json'].includes(path))return Promise.reject(new Error('Unknown live feed'));
  let p=inflight.get(path);
  if(!p){
   p=Promise.resolve().then(()=>{
    const controller=typeof AbortController==='function'?new AbortController():null;
    const timeout=controller?setTimeout(()=>controller.abort(),20000):null;
    return fetch('./'+path+'?refresh='+Date.now(),{cache:'no-store',...(controller?{signal:controller.signal}:{})})
     .finally(()=>{if(timeout!==null)clearTimeout(timeout);});
   });
   inflight.set(path,p);
   const remove=()=>{if(inflight.get(path)===p)inflight.delete(path);};
   p.then(remove,remove);
  }
  return p.then(response=>response.clone());
 }
 root.arcadeVisiblePoll=visiblePoll;
 root.arcadeReadFeed=readFeed;
})(typeof window==='undefined'?globalThis:window);
