/* Capture only complete public trophy ranking observations; no trophy or push writes. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const trend=require('../trophy-hunter-trends.js');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function loadRanker(){
 const script=read('script.js'),ctx={window:{}};
 vm.createContext(ctx);
 const count=script.slice(script.indexOf('window.arcadeCountableAwards='),script.indexOf('// Player stat cards:'));
 const rank=script.slice(script.indexOf('  function rankPlayers('),script.indexOf('  function playerButton('));
 vm.runInContext(count+'\n'+rank+'\nglobalThis.rankPlayers=rankPlayers;',ctx);
 for(const p of ['duel-permanent-awards.js','trivia-permanent-awards.js','fight-club-awards.js'])vm.runInContext(read(p),ctx);
 return ctx;
}
async function main(){
 const ledger=JSON.parse(read('verified-challenge-awards.json'));
 assert.equal(ledger.schema_version,1);assert(Array.isArray(ledger.awards));
 const ctx=loadRanker();
 const awards=await trend.fetchDynamic(ctx.window);
 const ranks=ctx.rankPlayers([...ledger.awards,...awards]);
 const file=path.join(root,'trophy-hunter-rank-history.json'),now=new Date();
 const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):trend.initial(now);
 const next=trend.record(previous,ranks,now);
 fs.writeFileSync(file+'.tmp',JSON.stringify(next,null,2)+'\n');fs.renameSync(file+'.tmp',file);
 console.log('Recorded complete Trophy Hunters ranks:',ranks.length,'on',trend.day(now));
}
module.exports={loadRanker};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
