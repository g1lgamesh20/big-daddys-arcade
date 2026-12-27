/* Capture complete public rank observations and finalize eligible annual championships. No pushes. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const trend=require('../trophy-hunter-trends.js'),points=require('../trophy-points.js'),seasons=require('./trophy_seasons.cjs');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function loadRanker(){
 const script=read('script.js'),gallery=read('achievement-showcase.js'),ctx={window:{},document:{getElementById:()=>({})}};
 vm.createContext(ctx);
 const count=script.slice(script.indexOf('window.arcadeCountableAwards='),script.indexOf('// Player stat cards:'));
 const rank=script.slice(script.indexOf('  function rankPlayers('),script.indexOf('  function playerButton('));
 for(const p of ['trophy-points.js','duel-permanent-awards.js','trivia-permanent-awards.js','fight-club-awards.js'])vm.runInContext(read(p),ctx);
 vm.runInContext(gallery.slice(0,gallery.indexOf('  // These are discovery hints only;'))+'})();',ctx);
 vm.runInContext(count+'\n'+rank+'\nglobalThis.rankPlayers=rankPlayers;',ctx);
 return ctx;
}
const files={competitive:'trophy-hunter-competitive-rank-history.json',legacy:'trophy-hunter-point-rank-history.json',classic:'trophy-hunter-classic-rank-history.json',season:'trophy-hunter-season-rank-history.json'};
function historyFor(mode,now,readHistory){
 const year=points.seasonYear(now),metric=points.metricFor(mode,year);
 let h=readHistory(files[mode]);
 if(!h&&mode==='classic'){
  const classic=readHistory('trophy-hunter-rank-history.json');
  if(classic?.schema_version===1&&!classic.metric)h={...classic,metric};
 }
 if(mode==='season'&&h&&h.metric!==metric){
  const prior=String(h.metric).match(/^trophy_season_(20\d{2})_v1$/);
  if(!prior||Number(prior[1])>=year)throw Error('Invalid prior Season history');
  h=null; // The finalized season archive preserves the previous year's standings.
 }
 return h||trend.initial(now,metric);
}
function writeJSON(name,data){const file=path.join(root,name);fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n');fs.renameSync(file+'.tmp',file);}
async function main(){
 const ledger=JSON.parse(read('verified-challenge-awards.json'));
 assert.equal(ledger.schema_version,1);assert(Array.isArray(ledger.awards));
 const ctx=loadRanker(),catalog=ctx.window.arcadePublicAchievementCatalog,countable=ctx.window.arcadeCountableAwards;
 const dynamic=await trend.fetchDynamic(ctx.window),now=new Date(),year=points.seasonYear(now);
 const readHistory=name=>fs.existsSync(path.join(root,name))?JSON.parse(read(name)):null;
 const archive=readHistory('trophy-hunter-seasons.json')||seasons.emptyArchive();
 const annual=seasons.evaluateSeasons(archive,ledger,dynamic,catalog,countable,now,process.env.ARCADE_SEASON_EVIDENCE_COMPLETE==='true');
 const all=[...ledger.awards,...annual.added,...dynamic],updates=[];
 for(const mode of Object.keys(files)){
  if(mode==='season'&&Number(points.easternDay(now).slice(0,4))<points.FIRST_SEASON)continue;
  const metric=points.metricFor(mode,year),ranks=points.rankPlayers(all,catalog,countable,mode,year);
  updates.push([files[mode],trend.record(historyFor(mode,now,readHistory),ranks,now,metric)]);
 }
 // Prepare every result before touching the archive or history. Annual ID is idempotent.
 if(JSON.stringify(annual.archive)!==JSON.stringify(archive))writeJSON('trophy-hunter-seasons.json',annual.archive);
 if(annual.added.length){ledger.awards.push(...annual.added);writeJSON('verified-challenge-awards.json',ledger);}
 for(const [file,value] of updates)writeJSON(file,value);
 console.log('Recorded complete Trophy Hunters modes:',updates.length,'on',trend.day(now),'Annual awards:',annual.added.length);
}
module.exports={loadRanker,historyFor,files};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
