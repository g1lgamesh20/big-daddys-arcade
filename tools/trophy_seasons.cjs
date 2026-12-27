/* Finalize genuinely completed calendar-year competitions; append annual awards only.
 * The seven-day verification window lets the usual late-approval workflow finish.
 * After finalization, records are immutable; a later exceptional correction needs
 * the operator to review the archived standings rather than silently revoke a title.
 */
const assert=require('node:assert/strict'),points=require('../trophy-points.js');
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
 }
 return archive;
}
function evaluateSeasons(archive,ledger,dynamic,catalog,countable,now=new Date(),allowFinalize=true){
 validateArchive(archive);assert.equal(ledger.schema_version,1);assert(Array.isArray(ledger.awards));assert(Array.isArray(dynamic));
 const next=structuredClone(archive),today=points.easternDay(now);
 const all=[...ledger.awards,...dynamic];
 // Validate every lifetime award first; a missing catalog/source must not crown a champion.
 points.rankPlayers(all,catalog,countable,'legacy');
 if(allowFinalize){
  for(let year=points.FIRST_SEASON;today>=String(year+1)+'-01-08';year++){
   if(Object.hasOwn(next.seasons,year))continue;
   const standings=points.rankPlayers(all,catalog,countable,'season',year);
   next.seasons[year]={year,finalized_at:now.toISOString(),standings,champions:standings.filter(r=>r.rank===1).map(r=>r.player)};
  }
 }
 validateArchive(next);
 const seen=new Map(ledger.awards.map(a=>[a.id,a])),added=[];
 for(const season of Object.values(next.seasons))for(const player of season.champions){
  const type=points.SEASON_TROPHY,id=type+':'+player+':'+season.year;
  if(seen.has(id)){const prior=seen.get(id);assert.equal(prior.type,type);assert.equal(prior.player,player);assert.equal(prior.event_year,season.year);continue;}
  added.push({id,type,player,name:'Trophy Hunter of the Year — '+season.year,date:season.year+'-12-31',event_year:season.year,verified_at:season.finalized_at,verification_method:'verified_trophy_season_final'});
 }
 return {archive:next,added};
}
module.exports={emptyArchive,validateArchive,evaluateSeasons};
