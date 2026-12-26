/* Public, read-only projection of server-verified trivia trophies. No answer data. */
(()=>{
 const catalog=Object.freeze([
 ['trivia_correct_1','🪙','Insert Coin','Answer your first Daily Retro Trivia question correctly.','common'],
 ['trivia_correct_25','📚','Arcade Scholar','Answer 25 Daily Retro Trivia questions correctly over your lifetime.','rare'],
 ['trivia_correct_100','🏛️','Gaming Historian','Answer 100 Daily Retro Trivia questions correctly over your lifetime.','epic'],
 ['trivia_correct_250','🧠','Human Encyclopedia','Answer 250 Daily Retro Trivia questions correctly over your lifetime.','legendary'],
 ['trivia_correct_500','💠','The Game Guru','Answer 500 Daily Retro Trivia questions correctly over your lifetime.','divine'],
 ['trivia_attendance_7','📅','Perfect Attendance','Submit an official Retro Trivia answer on 7 consecutive Eastern calendar days, correct or incorrect. Timeouts do not count.','uncommon'],
 ['trivia_streak_7','🔥','Trivia Hot Streak','Answer correctly on 7 consecutive Eastern calendar days.','uncommon'],
 ['trivia_streak_14','⚡','Two-Week Wonder','Answer correctly on 14 consecutive Eastern calendar days.','rare'],
 ['trivia_streak_30','🎯','Quiz Machine','Answer correctly on 30 consecutive Eastern calendar days.','rare'],
 ['trivia_streak_60','🚀','Unstoppable Mind','Answer correctly on 60 consecutive Eastern calendar days.','epic'],
 ['trivia_streak_90','🏅','Trivia Titan','Answer correctly on 90 consecutive Eastern calendar days.','epic'],
 ['trivia_streak_180','👑','Mind Marathon','Answer correctly on 180 consecutive Eastern calendar days.','legendary'],
 ['trivia_streak_365','💎','Year of Legends','Answer correctly on 365 consecutive Eastern calendar days.','divine']
 ].map(Object.freeze));
 window.arcadeTriviaAchievementCatalog=catalog;
 const names=new Map(catalog.map(x=>[x[0],x[2]]));
 let previous=[],pending=null,loadedAt=0,revision=0,pendingRevision=0;
 window.arcadeInvalidateTriviaAwards=()=>{loadedAt=0;++revision;};
 window.arcadeFetchTriviaAwards=()=>{
  if(pending)return pendingRevision===revision?pending:pending.then(()=>window.arcadeFetchTriviaAwards());
  if(loadedAt&&Date.now()-loadedAt<15000)return Promise.resolve(previous);
  const requestRevision=revision;pendingRevision=revision;
  pending=(async()=>{try{
   const res=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/arcade_trivia_awards?select=type,player,date,verified_at&order=verified_at.desc',{headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'},cache:'no-store'});
   if(!res.ok)throw Error('Trivia trophies unavailable');
   const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid trophies');
   const unique=new Map();
   for(const row of rows){
    if(!row||!names.has(row.type)||typeof row.player!=='string'||!/^[A-Z0-9 ]{1,24}$/.test(row.player)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.verified_at)))continue;
    const id=row.type+':'+row.player;
    if(!unique.has(id))unique.set(id,{id,type:row.type,player:row.player,date:row.date,verified_at:row.verified_at,name:names.get(row.type),game:'Daily Retro Trivia',verification_method:'server_verified_trivia'});
   }
   previous=[...unique.values()];if(revision===requestRevision)loadedAt=Date.now();
  }catch{}return previous;})().finally(()=>{pending=null;});
  return pending;
 };
})();
