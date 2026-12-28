/* Public, read-only projection of server-verified trivia trophies. No answer data. */
(()=>{
 const catalog=Object.freeze([
 ['trivia_correct_1','🪙','Insert Coin','Answer your first Daily Retro Trivia question correctly.','common'],
 ['trivia_correct_25','📚','Arcade Scholar','Answer 25 Daily Retro Trivia questions correctly over your lifetime.','rare'],
 ['trivia_correct_100','🏛️','Gaming Historian','Answer 100 Daily Retro Trivia questions correctly over your lifetime.','epic'],
 ['trivia_correct_250','🧠','Human Encyclopedia','Answer 250 Daily Retro Trivia questions correctly over your lifetime.','legendary'],
 ['trivia_correct_500','💠','The Game Guru','Answer 500 Daily Retro Trivia questions correctly over your lifetime.','divine'],
 ['trivia_attendance_7','📅','Perfect Attendance','Submit all 7 official answers in one Tuesday–Monday Eastern trivia week. Correct or incorrect counts; timeouts do not.','uncommon'],
 ['trivia_attendance_weeks_2','🕹️','Dedicated Player','Submit all 7 answers in each of 2 consecutive trivia weeks.','rare'],
 ['trivia_attendance_weeks_4','🎮','Arcade Devotee','Submit all 7 answers in each of 4 consecutive trivia weeks.','rare'],
 ['trivia_attendance_weeks_8','🏅','Creature of Habit','Submit all 7 answers in each of 8 consecutive trivia weeks.','epic'],
 ['trivia_attendance_weeks_12','🔥','Unwavering Dedication','Submit all 7 answers in each of 12 consecutive trivia weeks.','legendary'],
 ['trivia_attendance_180','👑','Faithful Legend','Submit an official answer on 180 consecutive Eastern calendar days, right or wrong.','legendary'],
 ['trivia_streak_3','🔥','Trivia Hot Streak','Answer correctly on 3 consecutive Eastern calendar days.','uncommon'],
 ['trivia_streak_5','⚡','Trivia Lightning','Answer correctly on 5 consecutive Eastern calendar days.','rare'],
 ['trivia_perfect_weeks_1','🏆','Flawless Victory','Answer all 7 questions correctly in one Tuesday–Monday Eastern trivia week.','epic'],
 ['trivia_perfect_weeks_2','🚀','Unstoppable Mind','Answer all questions correctly in 2 consecutive trivia weeks.','legendary'],
 ['trivia_perfect_weeks_4','💠','Mastermind','Answer all questions correctly in 4 consecutive trivia weeks (28 correct answers).','divine'],
 ['trivia_participation_25','🎟️','Frequent Visitor','Submit 25 official trivia answers over your lifetime. Right or wrong counts.','uncommon'],
 ['trivia_participation_100','🕹️','Arcade Regular','Submit 100 official trivia answers over your lifetime.','rare'],
 ['trivia_participation_250','📖','Trivia Enthusiast','Submit 250 official trivia answers over your lifetime.','epic'],
 ['trivia_participation_500','👑','Trivia Loyalist','Submit 500 official trivia answers over your lifetime.','legendary'],
 ['trivia_year_360','💎','Year of Legends','Submit 360 official answers within a single Eastern calendar year. Missed days are allowed. Earn once per qualifying year.','divine'],
 ['trivia_year_platinum','💠','The Trivia Divine Platinum','Earn Year of Legends in 5 different calendar years. The years need not be consecutive.','divine'],
 ['trivia_birthday','🎂','Birthday Bonus','Submit the official Daily Retro Trivia answer on your registered birthday, right or wrong.','common'],
 ['trivia_streak_7','🔥','Trivia Hot Streak','Answer correctly on 7 consecutive Eastern calendar days.','uncommon','retired'],
 ['trivia_streak_14','⚡','Two-Week Wonder','Answer correctly on 14 consecutive Eastern calendar days.','rare','retired'],
 ['trivia_streak_30','🎯','Quiz Machine','Answer correctly on 30 consecutive Eastern calendar days.','rare','retired'],
 ['trivia_streak_60','🚀','Unstoppable Mind','Answer correctly on 60 consecutive Eastern calendar days.','epic','retired'],
 ['trivia_streak_90','🏅','Trivia Titan','Answer correctly on 90 consecutive Eastern calendar days.','epic','retired'],
 ['trivia_streak_180','👑','Mind Marathon','Answer correctly on 180 consecutive Eastern calendar days.','legendary','retired'],
 ['trivia_streak_365','💎','Year of Legends','Answer correctly on 365 consecutive Eastern calendar days.','divine','retired'],
 ].map(Object.freeze));
 window.arcadeTriviaAchievementCatalog=catalog;
 const names=new Map(catalog.map(x=>[x[0],x[2]]));
 // Date is the authoritative Eastern earned day; annual awards get separate identities.
 function project(row){
   if(!row||!names.has(row.type)||typeof row.player!=='string'||!/^[A-Z0-9 ]{1,24}$/.test(row.player)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.verified_at)))return null;
   const year=row.type==='trivia_year_360'?Number(row.date.slice(0,4)):null;
   return {id:row.type+':'+row.player+(year?':'+year:''),type:row.type,player:row.player,date:row.date,verified_at:row.verified_at,name:names.get(row.type),game:'Daily Retro Trivia',verification_method:'server_verified_trivia',...(year?{event_year:year}:{})};
 }
 window.arcadeProjectTriviaAward=project;
 let previous=[],pending=null,loadedAt=0,revision=0,pendingRevision=0;
 window.arcadeInvalidateTriviaAwards=()=>{loadedAt=0;++revision;};
 window.arcadeFetchTriviaAwards=()=>{
  if(pending)return pendingRevision===revision?pending:pending.then(()=>window.arcadeFetchTriviaAwards());
  if(loadedAt&&Date.now()-loadedAt<15000)return Promise.resolve(previous);
  const requestRevision=revision;pendingRevision=revision;
  pending=(async()=>{try{
   const unique=new Map();
   // Deterministic paging also supports repeatable annual awards over many years.
   const endpoint='https://jrqzwlowxofnyqpmjgkg.supabase.co/rest/v1/arcade_trivia_awards?select=type,player,date,verified_at&order=verified_at.desc,type.asc,player.asc,date.asc';
   for(let offset=0;;offset+=100){
    const res=await fetch(endpoint+'&limit=100&offset='+offset,{headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'},cache:'no-store'});
    if(!res.ok)throw Error('Trivia trophies unavailable');
    const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid trophies');
    for(const row of rows){const a=project(row);if(a&&!unique.has(a.id))unique.set(a.id,a);}
    if(rows.length<100)break;
    if(offset>=100000)throw Error('Trivia trophy page safety limit');
   }
   previous=[...unique.values()];if(revision===requestRevision)loadedAt=Date.now();
  }catch{}return previous;})().finally(()=>{pending=null;});
  return pending;
 };
})();
