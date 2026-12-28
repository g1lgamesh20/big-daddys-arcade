/* Read-only awards derived from confirmed official Fight Club results. */
(()=>{
 const catalog=[{"type":"fight_club_second_wind","kind":"bonus","n":1,"emoji":"🥊","name":"Second Wind","rarity":"common"},{"type":"fight_club_participation","kind":"participation","n":1,"emoji":"🥊","name":"Fight Club Initiate","rarity":"common"},{"type":"fight_club_participation_5","kind":"participation","n":5,"emoji":"👊","name":"Bare Knuckle Brawler","rarity":"common"},{"type":"fight_club_participation_10","kind":"participation","n":10,"emoji":"🥉","name":"Underground Warrior","rarity":"uncommon"},{"type":"fight_club_participation_15","kind":"participation","n":15,"emoji":"🥈","name":"Fight Club Veteran","rarity":"rare"},{"type":"fight_club_participation_25","kind":"participation","n":25,"emoji":"🥇","name":"Underground Legend","rarity":"legendary"},{"type":"fight_club_participation_50","kind":"participation","n":50,"emoji":"💎","name":"Immortal Fighter","rarity":"divine"},{"type":"fight_club_streak_3","kind":"streak","n":3,"emoji":"🔥","name":"Always Ready","rarity":"uncommon"},{"type":"fight_club_streak_5","kind":"streak","n":5,"emoji":"⚔️","name":"Never Back Down","rarity":"rare"},{"type":"fight_club_streak_10","kind":"streak","n":10,"emoji":"🛡️","name":"The Unbreakable","rarity":"epic"},{"type":"fight_club_streak_20","kind":"streak","n":20,"emoji":"👑","name":"Fight Club Faithful","rarity":"divine"},{"type":"fight_club_victory","kind":"victory","n":1,"emoji":"🏆","name":"Fight Club Champion","rarity":"rare"},{"type":"fight_club_victory_3","kind":"victory","n":3,"emoji":"🥉","name":"Street Warrior","rarity":"uncommon"},{"type":"fight_club_victory_5","kind":"victory","n":5,"emoji":"🥈","name":"King of the Underground","rarity":"rare"},{"type":"fight_club_victory_10","kind":"victory","n":10,"emoji":"🥇","name":"Fight Club Dominator","rarity":"epic"},{"type":"fight_club_victory_25","kind":"victory","n":25,"emoji":"💎","name":"The Final Boss","rarity":"divine"}];
 window.arcadeFightClubAchievementCatalog=catalog;
 window.arcadeDeriveFightClubAwards=events=>{
  const awards=[],seen=new Set(),stats=new Map(),weeks=new Set();
  function award(type,name,player,date,method='operator_confirmed_fight_club'){const id=type+':'+player;if(seen.has(id))return;seen.add(id);awards.push({id,type,name,player,date,verification_method:method});}
  for(const row of [...events].sort((a,b)=>String(a.week).localeCompare(String(b.week)))){
   const date=row.week,event=row.record;
   if(date==='2026-12-17'&&Array.isArray(event?.christmas_fellowship_attendees))for(const p of event.christmas_fellowship_attendees)if(typeof p==='string'&&p.trim())award('legacy_christmas_fellowship_2026','Christmas Fellowship 2026',p,date,'operator_confirmed_fellowship_attendance');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||weeks.has(date)||event?.status!=='completed'||!Array.isArray(event.participants)||!Array.isArray(event.winners))continue;
   weeks.add(date);
   const openingPlayers=new Set(event.participants.filter(p=>typeof p==='string'&&p.trim())),winners=new Set(event.winners.filter(p=>openingPlayers.has(p))),players=new Set(openingPlayers),bonusPlayers=new Set();
   for(const round of event.bonus_rounds||[])if(round?.status==='completed'&&Array.isArray(round.participants))for(const p of round.participants)if(typeof p==='string'&&p.trim()){players.add(p);bonusPlayers.add(p);}
   for(const [p,s] of stats)if(!players.has(p))s.streak=0;
   for(const player of players){
    const s=stats.get(player)||{participation:0,streak:0,longestStreak:0,victory:0,bonus:0};stats.set(player,s);
    s.participation++;s.streak++;s.longestStreak=Math.max(s.longestStreak,s.streak);if(winners.has(player))s.victory++;if(bonusPlayers.has(player))s.bonus++;
    for(const a of catalog)if(s[a.kind]>=a.n)award(a.type,a.name,player,date);
    if(date==='2026-12-17')award('legacy_fight_club_2026','The Original Eight-Bit Brawlers',player,date);
   }
  }window.arcadeFightClubProgress=Object.fromEntries([...stats].map(([p,s])=>[p,{fight_club_participation:s.participation,fight_club_streak:s.longestStreak,fight_club_victory:s.victory,fight_club_bonus:s.bonus}]));return awards;
 };
 window.arcadeFightClubProgress=null;
 window.arcadeFetchFightClubAwards=async()=>{
  try{const r=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/fight-club-event',{cache:'no-store',headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'}});if(!r.ok)return [];
   const data=await r.json();return data.ok===true&&Array.isArray(data.events)?window.arcadeDeriveFightClubAwards(data.events):[];
  }catch{return [];}
 };
})();
