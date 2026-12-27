/* Verified calendar-year achievements and finalized season championships.
 * Awards are append-only; finalized standings/milestones are immutable.
 */
const assert=require('node:assert/strict'),points=require('../trophy-points.js');
const MILESTONES=new Set([...Object.keys(points.SEASON_THRESHOLDS),'season_all_year_long']);
const PODIUM={1:points.SEASON_TROPHY,2:'legacy_season_runner_up',3:'legacy_season_bronze'};
const MONTHS=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
function emptyArchive(){return {schema_version:1,first_season:points.FIRST_SEASON,seasons:{}};}
function validateArchive(archive){
 assert.equal(archive?.schema_version,1);assert.equal(archive.first_season,points.FIRST_SEASON);
 assert(archive.seasons&&typeof archive.seasons==='object'&&!Array.isArray(archive.seasons));
 for(const [year,season] of Object.entries(archive.seasons)){
  assert(/^20\d{2}$/.test(year)&&Number(year)>=points.FIRST_SEASON);
  assert.equal(season.year,Number(year));assert(Number.isFinite(Date.parse(season.finalized_at)));
  assert(points.easternDay(new Date(season.finalized_at))>=String(Number(year)+1)+'-01-08');
  assert(Array.isArray(season.standings)&&Array.isArray(season.champions));
  const seen=new Set();let last=Infinity,rank=0;
  season.standings.forEach((r,i)=>{
   assert(typeof r.player==='string'&&/^[A-Z0-9 ]{1,24}$/.test(r.player)&&!seen.has(r.player));seen.add(r.player);
   assert(Number.isSafeInteger(r.points)&&r.points>0&&r.points<=last&&Number.isSafeInteger(r.count)&&r.count>0&&r.points>=r.count);
   if(r.points!==last)rank=i+1;assert.equal(r.rank,rank);last=r.points;
  });
  assert.deepEqual(season.champions,season.standings.filter(r=>r.rank===1).map(r=>r.player));
  // Older archives without milestone evidence remain readable. Never invent it.
  if(season.milestones!==undefined){
   assert(Array.isArray(season.milestones));const ids=new Set();
   for(const m of season.milestones){
    assert(m&&MILESTONES.has(m.type)&&seen.has(m.player));
    const id=m.type+':'+m.player;assert(!ids.has(id));ids.add(id);
    assert.equal(points.earnedYear({id,type:m.type,date:m.date},{}),season.year);
    const r=season.standings.find(x=>x.player===m.player);
    if(m.type==='season_all_year_long'){assert.deepEqual(m.months,MONTHS);}
    else assert(r.points>=points.SEASON_THRESHOLDS[m.type]);
   }
  }
 }
 return archive;
}
function milestoneEvidence(all,catalog,countable,year,today){
 return points.seasonProgress(all,catalog,countable,year,today).flatMap(p=>
  Object.entries(p.dates).map(([type,date])=>({type,player:p.player,date,...(type==='season_all_year_long'?{months:p.months}:{})})));
}
function evaluateSeasons(archive,ledger,dynamic,catalog,countable,now=new Date(),allowFinalize=true){
 validateArchive(archive);assert.equal(ledger.schema_version,1);assert(Array.isArray(ledger.awards));assert(Array.isArray(dynamic));
 const next=structuredClone(archive),today=points.easternDay(now),currentYear=Number(today.slice(0,4));
 const all=[...ledger.awards,...dynamic];
 // Do not issue any new season award unless every awarded type has a known value.
 points.rankPlayers(all,catalog,countable,'legacy');
 const seen=new Map(ledger.awards.map(a=>[a.id,a])),added=[];
 assert.equal(seen.size,ledger.awards.length);
 function award(type,player,year,date,verifiedAt,method,repeatable=true){
  assert(catalog[type]&&points.isSeasonAchievement(type,catalog));
  const id=type+':'+player+(repeatable?':'+year:'');
  if(seen.has(id)){
   const prior=seen.get(id);assert.equal(prior.type,type);assert.equal(prior.player,player);assert.equal(prior.event_year,year);return;
  }
  const row={id,type,player,name:catalog[type].name+(repeatable?' — '+year:''),game:'Trophy Hunters Season',date,event_year:year,verified_at:verifiedAt,verification_method:method};
  added.push(row);seen.set(id,row);
 }
 // A complete observation can award milestones in the ongoing year or any
 // not-yet-finalized prior year, including late verified December records.
 if(allowFinalize)for(let year=points.FIRST_SEASON;year<=currentYear;year++){
  if(Object.hasOwn(next.seasons,year))continue;
  const milestones=milestoneEvidence(all,catalog,countable,year,today);
  if(today>=String(year+1)+'-01-08'){
   const standings=points.rankPlayers(all,catalog,countable,'season',year);
   next.seasons[year]={year,finalized_at:now.toISOString(),standings,champions:standings.filter(r=>r.rank===1).map(r=>r.player),milestones};
  }else{
   for(const m of milestones)award(m.type,m.player,year,m.date,now.toISOString(),'verified_trophy_season_milestone');
  }
 }
 validateArchive(next);
 // Finalized archive is the authoritative source for podiums and career
 // milestones. Re-running repairs missing ledger writes but never revokes.
 const titleYears=new Map();
 for(const season of Object.values(next.seasons).sort((a,b)=>a.year-b.year)){
  const year=season.year,date=year+'-12-31',verifiedAt=season.finalized_at;
  for(const m of season.milestones||[])award(m.type,m.player,year,m.date,verifiedAt,'verified_trophy_season_milestone');
  for(const r of season.standings)if(PODIUM[r.rank])award(PODIUM[r.rank],r.player,year,date,verifiedAt,'verified_trophy_season_final');
  for(const player of season.champions){
   const years=titleYears.get(player)||[];
   if(years.length&&years[years.length-1]===year-1&&!years.some((v,i)=>i>0&&v===years[i-1]+1))
    award('season_defending_champion',player,year,date,verifiedAt,'verified_trophy_season_career',false);
   years.push(year);titleYears.set(player,years);
   if(years.length===3)award('season_dynasty',player,year,date,verifiedAt,'verified_trophy_season_career',false);
   if(years.length===5)award('divine_season_master_of_ages',player,year,date,verifiedAt,'verified_trophy_season_career',false);
  }
 }
 return {archive:next,added};
}
module.exports={emptyArchive,validateArchive,milestoneEvidence,evaluateSeasons};
