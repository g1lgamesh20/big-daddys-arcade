const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const points=require('../trophy-points.js'),{loadRanker}=require('./capture_trophy_hunter_ranks.cjs');
const {emptyArchive,evaluateSeasons,validateArchive}=require('./trophy_seasons.cjs');
const {compareTrophies}=require('../trophy-hunter-compare.js');
const {window:{arcadePublicAchievementCatalog:catalog,arcadeCountableAwards:countable}}=loadRanker();
const ledger=rows=>({schema_version:1,awards:rows});
const row=(type,player,date,id,extra={})=>({id:id||type+':'+player+':'+date,type,player,date,...extra});
const evaluate=(rows,time,archive=emptyArchive(),complete=true,dynamic=[])=>evaluateSeasons(archive,ledger(rows),dynamic,catalog,countable,new Date(time),complete);
const seasonTypes=Object.keys(catalog).filter(k=>points.isSeasonAchievement(k,catalog));
assert.equal(Object.values(catalog).filter(m=>m.category==='season').length,11);
assert.equal(catalog.divine_season_master_of_ages.category,'divine');
assert.equal(seasonTypes.length,12);
const expected={legacy_trophy_hunter_of_the_year:3,legacy_season_runner_up:3,legacy_season_bronze:3,season_hunt_begins:1,season_points_25:2,season_points_50:5,season_points_100:10,season_points_250:15,season_all_year_long:15,season_defending_champion:15,season_dynasty:15,divine_season_master_of_ages:25};
for(const [key,value] of Object.entries(expected)){assert(points.isSeasonAchievement(key,catalog));assert.equal(points.valueForKey(key,catalog),value);}
const actual=JSON.parse(fs.readFileSync(path.join(__dirname,'../verified-challenge-awards.json'),'utf8')).awards;
assert.equal(evaluate(actual,'2027-01-01T04:59:59Z').added.length,0); // Still 2026 in the arcade.
const rows=[];
for(let month=1;month<=12;month++)for(let d=1;d<=3;d++){
 const date='2027-'+String(month).padStart(2,'0')+'-'+String(d).padStart(2,'0');
 rows.push(row('daily_champion','DON',date));
}
// VJG earned 50; FO and SPC tie at rank 3. The duplicate is never double-scored.
for(let d=1;d<=5;d++)rows.push(row('daily_champion','VJG','2027-02-0'+d));
for(const player of ['FO','SPC'])for(let d=1;d<=2;d++)rows.push(row('daily_champion',player,'2027-03-0'+d));
rows.push(row('daily_champion','DON','2028-01-01T04:59:00Z','late-december',{verified_at:'2028-01-03T00:00:00Z'}));
rows.push(row('daily_champion','VJG','2028-01-01T05:00:00Z','new-year'));
const dup={...rows[0]};
const before=evaluate([...rows,dup].filter((r,i,a)=>a.findIndex(x=>x.id===r.id)===i),'2027-01-01T05:00:00Z');
assert.equal(before.added.length,1);
assert.equal(before.added[0].type,'season_hunt_begins');
assert.equal(before.added[0].date,'2027-01-01');
assert.deepEqual(evaluate(rows,'2027-01-01T05:00:00Z',emptyArchive(),true,[dup]).added,before.added);
const incomplete=evaluate(rows,'2027-12-31T23:59:59Z',emptyArchive(),false);
assert.equal(incomplete.added.length,0);
// Late November/December awards attributed to real month; year precision alone is not month evidence.
const unknown=row('olympic_champion','POD','2027','unknown-month',{event_year:2027});
assert.equal(points.earnedPeriod(unknown,catalog),'2027');
const monthly=row('gotm_podium_1','POD','2028-01-02','monthly-dec',{event_month:'2027-12'});
assert.equal(points.earnedPeriod(monthly,catalog),'2027-12');
const withMonths=[...rows,unknown,monthly];
const p=points.seasonProgress(withMonths,catalog,countable,2027,'2028-01-08').find(r=>r.player==='POD');
assert.deepEqual(p.months,['12']);
const current=evaluate(rows,'2027-12-31T23:59:59Z');
const dons=current.added.filter(a=>a.player==='DON');
assert.equal(dons.length,6);assert(dons.some(a=>a.type==='season_all_year_long'));
assert.equal(dons.find(a=>a.type==='season_points_25').date,'2027-01-03');
assert.equal(dons.find(a=>a.type==='season_all_year_long').date,'2027-12-01');
assert(!current.added.some(a=>a.type.startsWith('legacy_')));
const currentRows=[...rows,...current.added];
assert.equal(evaluate(currentRows,'2027-12-31T23:59:59Z').added.length,0);
const rank=(rows,mode,year=2027)=>points.rankPlayers(rows,catalog,countable,mode,year);
assert.deepEqual(rank(rows,'season'),rank(currentRows,'season'));
for(const mode of ['competitive','legacy'])assert.equal(rank(currentRows,mode).find(x=>x.player==='DON').points-rank(rows,mode).find(x=>x.player==='DON').points,48);
assert.equal(rank(currentRows,'classic').find(x=>x.player==='DON').count-rank(rows,'classic').find(x=>x.player==='DON').count,6);
assert.equal(compareTrophies(currentRows,'DON','VJG',catalog,countable,'season',2027).leftPoints,370);
assert.equal(evaluate(currentRows,'2028-01-08T04:59:59Z').added.filter(x=>x.type.startsWith('legacy_')).length,0);
const finalized=evaluate(currentRows,'2028-01-08T05:00:00Z');
assert.deepEqual(finalized.archive.seasons[2027].champions,['DON']);
assert.deepEqual(finalized.added.filter(a=>a.type.startsWith('legacy_')).map(a=>[a.type,a.player]),[
 ['legacy_trophy_hunter_of_the_year','DON'],['legacy_season_runner_up','VJG'],['legacy_season_bronze','FO'],['legacy_season_bronze','SPC']
]);
assert(finalized.added.some(a=>a.type==='season_hunt_begins'&&a.player==='VJG'&&a.event_year===2028));
const merged=[...currentRows,...finalized.added];
assert.equal(evaluate(merged,'2028-01-10T05:00:00Z',finalized.archive).added.length,0);
assert.equal(evaluate(rows,'2028-01-10T05:00:00Z',finalized.archive).added.filter(a=>a.event_year===2027).length,finalized.archive.seasons[2027].milestones.length+4);
const tampered=structuredClone(finalized.archive);tampered.seasons[2027].milestones[0].type='season_dynasty';assert.throws(()=>validateArchive(tampered));
// No milestone can generate another milestone, even alone or in a later year.
const onlyAwards=current.added.filter(a=>a.player==='DON');
assert.equal(rank(onlyAwards,'season').length,0);
assert.equal(evaluate(onlyAwards,'2028-01-01T05:00:00Z').added.length,0);
// Career milestones come solely from frozen first-place standings, not runner-up
// finishes or a trophy import; the Dynasty and Master wins need not be consecutive.
const archive=emptyArchive();
for(const year of [2027,2028,2029,2030,2031,2032,2033]){
 const player=[2027,2028,2030,2031,2033].includes(year)?'DON':'FO';
 archive.seasons[year]={year,finalized_at:(year+1)+'-01-08T05:00:00Z',standings:[{player,points:100,count:10,rank:1}],champions:[player]};
}
const career=evaluate([],'2034-01-08T05:00:00Z',archive,false);
const careerAwards=career.added.filter(a=>a.player==='DON'&&a.verification_method==='verified_trophy_season_career');
assert.deepEqual(careerAwards.map(a=>[a.type,a.event_year]),[['season_defending_champion',2028],['season_dynasty',2030],['divine_season_master_of_ages',2033]]);
assert(careerAwards.every(a=>a.id===a.type+':DON'));
assert.equal(evaluate(career.added,'2034-01-09T05:00:00Z',archive,false).added.length,0);
assert.equal(rank(careerAwards,'season',2033).length,0);
// The real gallery's ownership mapping must recognize each new trophy type.
const src=fs.readFileSync(path.join(__dirname,'../achievement-showcase.js'),'utf8');
const context={window:{arcadeCountableAwards:countable},awards:[]};vm.createContext(context);
vm.runInContext(src.slice(src.indexOf('  const uniqueAwards='),src.indexOf('  function progress('))+'globalThis.unlocked=unlocked;',context);
for(const type of seasonTypes){context.awards=[{id:type+':DON',type,player:'DON',date:'2027-01-01'}];assert(context.unlocked('DON',{kind:type,category:catalog[type].category}));assert(!context.unlocked('VJG',{kind:type,category:catalog[type].category}));}
console.log('PASS: 12 seasonal rarities, live threshold awards, 12 distinct months, Eastern time, future award guard, duplicate safety, repeat years, podium ties, career titles, archive repair, no season score feedback, gallery ownership');
