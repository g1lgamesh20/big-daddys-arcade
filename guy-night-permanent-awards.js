/* Read-only permanent Guy Night achievement projection. Never grants a badge. */
(() => {
 let previous=[],pending=null,loadedAt=0,revision=0;
 window.addEventListener('arcade-guy-night-badges-changed',()=>{revision++;loadedAt=0;pending=null;});
 window.arcadeFetchGuyNightAwards=()=>{
  if(pending)return pending;
  if(Date.now()-loadedAt<15000)return Promise.resolve(previous);
  const generation=revision;
  const task=(async()=>{try{
   const response=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/rpc/arcade_guy_night_permanent_awards',{method:'POST',headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi','Content-Type':'application/json'},body:'{}',cache:'no-store'});
   if(!response.ok)throw Error('Guy Night awards unavailable');
   const rows=await response.json();if(!Array.isArray(rows))throw Error('Invalid Guy Night awards');
   if(generation===revision){previous=rows.filter(a=>a?.type==='secret_everyday_hero'&&typeof a.player==='string'&&a.id===a.type+':'+a.player&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&Number.isFinite(Date.parse(a.verified_at))).map(a=>({...a,name:'Everyday Hero'}));loadedAt=Date.now();}
  }catch(_){}return previous;})().finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 };
})();
