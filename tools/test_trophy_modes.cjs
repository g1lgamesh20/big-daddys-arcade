const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const p=require('../trophy-points.js'),trend=require('../trophy-hunter-trends.js'),{loadRanker,historyFor}=require('./capture_trophy_hunter_ranks.cjs');
const {emptyArchive,evaluateSeasons,validateArchive}=require('./trophy_seasons.cjs'),{compareTrophies}=require('../trophy-hunter-compare.js');
const ctx=loadRanker(),catalog=ctx.window.arcadePublicAchievementCatalog,countable=ctx.window.arcadeCountableAwards;
const row=(type,player,date,suffix='',extra={})=>({id:type+':'+player+suffix,type,player,date,...extra});
const fixture=[
 row('olympic_champion','DON','2027-04-01',':2027',{event_year:2027,game:'Arcade Olympics'}),
 row('arcade_olympics_milestone','DON','2026-04-01',':10',{event_year:2026}),
 row('olympic_founding','DON','2015',':2015'),
 row('divine_ascended','DON','2027-04-01'),
 row('divine_golden_god','DON','2026-12-20'),
 row('duel_issue','VJG','2027-01-01'),
 row('daily_champion','VJG','2027-01-02',':1'),
 row('daily_champion','VJG','2027-01-02',':1'), // duplicate
 row('legacy_road_trip_2026','FO','2026-09-05'),
 row('olympic_silver','BOB','2027-04-01',':2027'),
 row('trivia_correct_1','VJG','2026-12-31','', {verified_at:'2027-01-02T00:00:00Z'}),
 row('legacy_trophy_hunter_of_the_year','DON','2027-12-31',':2027',{event_year:2027}),
];
const rank=(mode,year=2027,rows=fixture)=>p.rankPlayers(rows,catalog,countable,mode,year);
const score=(mode,player)=>rank(mode).find(x=>x.player===player);
assert.equal(p.seasonYear(new Date('2027-01-01T04:59:59Z')),2027);
assert.equal(p.easternDay(new Date('2027-01-01T04:59:59Z')),'2026-12-31');
assert.equal(p.easternDay(new Date('2027-01-01T05:00:00Z')),'2027-01-01');
assert.equal(p.earnedYear({id:'daily_champion:DON',type:'daily_champion',date:'2028-01-01T04:59:59Z'},catalog),2027);
assert.equal(p.earnedYear({id:'daily_champion:DON',type:'daily_champion',date:'2028-01-01T05:00:00Z'},catalog),2028);
assert.equal(p.earnedYear({id:'gotm_podium_1:DON',type:'gotm_podium_1',date:'2028-01-02',event_month:'2027-12'},catalog),2027);
assert.equal(p.earnedYear({id:'daily_champion:DON',type:'daily_champion',date:'2027-02-30'},catalog),null);
assert.equal(p.earnedYear({id:'daily_champion:DON',type:'daily_champion',verified_at:'2027-01-02'},catalog),null);
assert.equal(p.earnedYear(fixture[0],catalog),2027);
assert.equal(score('competitive','DON').points,28); // Golden God + annual Legacy, no Olympics
assert.equal(score('legacy','DON').points,86);
assert.equal(score('classic','DON').count,6);
assert.equal(score('classic','DON').points,6);
assert(!score('competitive','BOB'));
assert.equal(score('season','DON').points,40); // Olympic gold + Ascended, no annual reward
assert.equal(score('season','VJG').count,2);
assert.equal(rank('season',2028).length,0);
assert.equal(score('competitive','VJG').count,3);
for(const mode of Object.keys(p.MODES)){
 const r=compareTrophies(fixture,'DON','VJG',catalog,countable,mode,2027);
 assert.equal(r.leftPoints,score(mode,'DON').points);assert.equal(r.rightPoints,score(mode,'VJG').points);
}
const historyTime=new Date('2027-01-08T06:00:00Z');
const competitive=trend.record(trend.initial(historyTime,p.metricFor('competitive')),rank('competitive'),historyTime,p.metricFor('competitive'));
assert.equal(trend.bestFor(competitive,'DON',p.metricFor('competitive')).rank,1);
assert.equal(trend.bestFor(competitive,'DON',p.metricFor('legacy')),null);
const prev=trend.record(trend.initial(historyTime,p.metricFor('season',2027)),rank('season'),historyTime,p.metricFor('season',2027));
assert.equal(historyFor('season',new Date('2028-01-01T05:00:00Z'),()=>prev).metric,p.metricFor('season',2028));
assert.equal(historyFor('season',new Date('2028-01-01T05:00:00Z'),()=>prev).snapshots['2027-01-08'],undefined);
const legacyCount={schema_version:1,started_on:'2026-12-22',updated_at:null,snapshots:{},best:{}};
assert.equal(historyFor('classic',historyTime,name=>name==='trophy-hunter-rank-history.json'?legacyCount:null).metric,p.metricFor('classic'));
assert(!legacyCount.metric);
// Tie champions, no score amplification, verification window, late approvals, immutable archive, idempotent award repair.
const winners=[row('divine_golden_god','DON','2027-03-01'),row('divine_golden_god','VJG','2027-12-31','',{verified_at:'2028-01-03T00:00:00Z'}),row('duel_issue','FO','2028-01-01')];
const ledger={schema_version:1,awards:winners};
const run=(archive,now,l=ledger,allow=true)=>evaluateSeasons(archive,l,[],catalog,countable,new Date(now),allow);
assert.equal(run(emptyArchive(),'2028-01-08T04:59:59Z').added.filter(a=>a.type===p.SEASON_TROPHY).length,0);
assert.equal(run(emptyArchive(),'2028-01-08T05:00:00Z',ledger,false).added.length,0);
const final=run(emptyArchive(),'2028-01-08T05:00:00Z');
assert.deepEqual(final.archive.seasons[2027].champions,['DON','VJG']);
assert.equal(final.added.filter(a=>a.type===p.SEASON_TROPHY).length,2);assert(final.added.filter(a=>a.type===p.SEASON_TROPHY).every(a=>a.date==='2027-12-31'));
const withAwards={schema_version:1,awards:[...winners,...final.added]};
assert.equal(run(final.archive,'2028-01-09T05:00:00Z',withAwards).added.length,0);
assert.deepEqual(run(final.archive,'2028-01-09T05:00:00Z',withAwards).archive,final.archive);
assert.equal(run(final.archive,'2028-01-09T05:00:00Z').added.length,final.added.length);
assert.equal(rank('season',2027,withAwards.awards).find(r=>r.player==='DON').points,25);
assert.equal(rank('legacy',2027,withAwards.awards).find(r=>r.player==='DON').points,31);
assert.equal(rank('season',2028,withAwards.awards).find(r=>r.player==='FO').points,1);
assert.throws(()=>validateArchive({...final.archive,seasons:{2027:{...final.archive.seasons[2027],champions:['FO']}}}));
const actual=JSON.parse(fs.readFileSync(path.join(__dirname,'../verified-challenge-awards.json'),'utf8')).awards;
const eligible=p.eligibleAwards(actual,catalog,countable,'competitive');
assert(eligible.every(a=>!p.isOlympic(a,catalog)));
for(const r of rank('legacy',2027,actual)){
 const non=rank('competitive',2027,actual).find(a=>a.player===r.player)?.points||0;
 const olympic=p.countedAwards(actual,countable).filter(a=>a.player===r.player&&p.isOlympic(a,catalog)).reduce((sum,a)=>sum+p.valueForKey(p.trophyKey(a,catalog),catalog),0);
 assert.equal(r.points,non+olympic);
}
console.log('PASS: four modes, Olympic scope, year attribution, 2027 inaugural season, separate histories, co-champions, verification grace, no recursive Season points, permanent annual IDs, real ledger');
