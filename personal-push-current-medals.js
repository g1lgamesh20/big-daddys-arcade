/* Pure validator for a CURRENT medal snapshot derived from the approved iScored
 * getAllScores response. Not a fetcher and never a browser authority.
 * Trusted server must fetch and authenticate the source independently.
 */
const positive=v=>/^[1-9][0-9]*$/.test(String(v??""))&&Number.isSafeInteger(Number(v));
const handle=v=>typeof v==="string"?v.trim().toUpperCase():"";
export function buildCurrentMedalIndex(raw,{trustedSource=false}={}){
  const index=new Map();
  if(!trustedSource||!raw||!Array.isArray(raw.scores)) return index;
  const best=new Map(),conflicts=new Set(),seenIds=new Map();
  for(const row of raw.scores){
    if(!row||!positive(row.id)||row.game===null||row.game===undefined||
       typeof row.gameName!=="string"||!row.gameName.trim()||
       !/^[A-Z0-9 ]{1,24}$/.test(handle(row.name))||
       typeof row.score==="boolean"||!/^[0-9]+$/.test(String(row.score??""))||
       !Number.isSafeInteger(Number(row.score))) continue;
    const id=Number(row.id),owner=handle(row.name),game=String(row.game),score=Number(row.score);
    const old=seenIds.get(id);
    if(old&&(old.owner!==owner||old.game!==game||old.score!==score)) conflicts.add(id);
    seenIds.set(id,{owner,game,score});
    const key=JSON.stringify([game,owner]),prev=best.get(key);
    const date=String(row.date??"");
    if(!prev||score>prev.score||(score===prev.score&&date>prev.date))
      best.set(key,{id,owner,game,score,date});
  }
  const games=new Map();
  for(const row of best.values()){
    if(!games.has(row.game))games.set(row.game,[]);
    games.get(row.game).push(row);
  }
  for(const rows of games.values()){
    rows.sort((a,b)=>b.score-a.score||a.owner.localeCompare(b.owner));
    let rank=0,prior=null;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.score!==prior)rank=i+1;
      prior=row.score;
      if(rank>3)break;
      if(conflicts.has(row.id))continue;
      index.set(row.id,{scoreId:row.id,ownerHandle:row.owner,rank,
        medal:["gold","silver","bronze"][rank-1],verified:true,isMedal:true});
    }
  }
  return index;
}
export function resolveCurrentMedal(index,scoreId){
  return positive(scoreId)&&index instanceof Map?index.get(Number(scoreId))??null:null;
}
