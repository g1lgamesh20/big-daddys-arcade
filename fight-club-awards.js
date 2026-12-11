window.arcadeFetchFightClubAwards=async()=>{
 try{
  const r=await fetch('./thursday-challenge-state.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return [];
  const history=(await r.json()).fight_club_history||{}, awards=[],seen=new Set();
  for(const [date,event] of Object.entries(history).sort()){
   if(event.status!=='completed')continue;
   for(const [players,type,name] of [[event.participants,'fight_club_participation','Fight Club Initiate'],[event.winners,'fight_club_victory','Fight Club Champion']]){
    for(const player of players||[]){const id=type+':'+player;if(seen.has(id))continue;seen.add(id);awards.push({id,type,name,player,date,verification_method:'operator_confirmed_fight_club'});}
   }
  }return awards;
 }catch{return [];}
};
