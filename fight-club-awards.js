window.arcadeFetchFightClubAwards=async()=>{
 try{
  const r=await fetch('https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/fight-club-event',{cache:'no-store',headers:{apikey:'sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi'}});if(!r.ok)return [];
  const history=Object.fromEntries(((await r.json()).events||[]).map(e=>[e.week,e.record])), awards=[],seen=new Set();
  for(const [date,event] of Object.entries(history).sort()){
   if(event.status!=='completed')continue;
   for(const [players,type,name] of [[event.participants,'fight_club_participation','Fight Club Initiate'],[event.winners,'fight_club_victory','Fight Club Champion']]){
    for(const player of players||[]){const id=type+':'+player;if(seen.has(id))continue;seen.add(id);awards.push({id,type,name,player,date,verification_method:'operator_confirmed_fight_club'});}
   }
  }return awards;
 }catch{return [];}
};
