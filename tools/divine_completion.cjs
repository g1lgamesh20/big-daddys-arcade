// Trusted scheduled evaluator using the same catalog and ownership rules as the gallery.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function evaluate(ledger,duels,now=new Date(),trivia=[],heroes=[]){
  assert.equal(ledger.schema_version,1);assert(Array.isArray(ledger.awards));assert(Array.isArray(duels));assert(Array.isArray(trivia));assert(Array.isArray(heroes));
  const script=read('script.js'),gallery=read('achievement-showcase.js');
  const ctx={window:{},document:{getElementById:()=>({})}};
  vm.createContext(ctx);vm.runInContext(script.split('// Player stat cards:')[0],ctx);
  vm.runInContext(read('duel-permanent-awards.js'),ctx);
  vm.runInContext(read('trivia-permanent-awards.js'),ctx);
  vm.runInContext(gallery.slice(0,gallery.indexOf('  // Public, read-only achievement descriptions'))+'globalThis.entries=entries;globalThis.rarities=APPROVED_RARITY;})();',ctx);
  const eligible=ctx.entries.filter(e=>e.status==='live'&&e.category!=='legacy'&&e.category!=='divine'&&e.category!=='season');
  const legendary=eligible.filter(e=>ctx.rarities[e.id]==='legendary');
  assert(eligible.length>0&&legendary.length>0);
  const known=new Set(ctx.window.arcadeDuelAchievementCatalog.map(x=>x[0]));known.add('divine_god_of_war');
  const seen=new Set(ledger.awards.map(a=>a.id));assert.equal(seen.size,ledger.awards.length);
  const merged=[...ledger.awards],added=[];
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  for(const row of duels){
    if(!known.has(row.type)||typeof row.player!=='string'||row.id!==row.type+':'+row.player||!/^\d{4}-\d{2}-\d{2}$/.test(row.date))throw Error('Invalid Duel award row');
    if(!seen.has(row.id)){merged.push(row);seen.add(row.id);}
    if(row.type==='divine_god_of_war'&&!ledger.awards.some(a=>a.id===row.id))added.push({...row,name:'The God of War',verification_method:'server_verified_divine_milestone',verified_at:now.toISOString(),date:day});
  }
  const triviaNames=new Map(ctx.window.arcadeTriviaAchievementCatalog.map(x=>[x[0],x[2]]));
  for(const row of trivia){
    if(!row||!triviaNames.has(row.type)||typeof row.player!=='string'||!/^[A-Z0-9 ]{1,24}$/.test(row.player)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.verified_at)))throw Error('Invalid Trivia award row');
    const annual=row.type==='trivia_year_360'?Number(row.date.slice(0,4)):null;
    const id=row.type+':'+row.player+(annual?':'+annual:'');
    if(!seen.has(id)){merged.push({...row,id,...(annual?{event_year:annual}:{}),name:triviaNames.get(row.type),game:'Daily Retro Trivia',verification_method:'server_verified_trivia'});seen.add(id);}
  }
  for(const row of heroes){
    if(!row||row.type!=='secret_everyday_hero'||typeof row.player!=='string'||!/^[A-Z0-9 ]{1,24}$/.test(row.player)||row.id!==row.type+':'+row.player||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.verified_at)))throw Error('Invalid Guy Night award row');
    if(!seen.has(row.id)){const award={...row,name:'Everyday Hero',verification_method:'server_verified_guy_night_hero'};merged.push(award);added.push(award);seen.add(row.id);}
  }
  const one={window:ctx.window,awards:merged,entries:ctx.entries};vm.createContext(one);
  vm.runInContext(gallery.slice(gallery.indexOf('  const uniqueAwards='),gallery.indexOf('  function progress('))+'globalThis.unlocked=unlocked;',one);
  for(const player of new Set(merged.map(a=>a.player).filter(Boolean))){
    for(const [kind,name,required] of [['divine_final_form','The Final Form',legendary],['divine_platinum','The Divine Platinum',eligible]]){
      const id=kind+':'+player;
      if(!seen.has(id)&&required.every(e=>one.unlocked(player,e))){
        added.push({id,type:kind,name,player,date:day,verified_at:now.toISOString(),verification_method:'server_verified_divine_milestone',milestone:required.length});seen.add(id);
      }
    }
  }
  return added;
}
async function main(){
  const file=path.join(root,'verified-challenge-awards.json'),ledger=JSON.parse(fs.readFileSync(file,'utf8'));
  const source=read('duel-permanent-awards.js');
  const endpoint=source.match(/https:\/\/[^']+\/rest\/v1\/rpc\/arcade_duel_permanent_awards/)[0];
  const apikey=source.match(/apikey:'([^']+)'/)[1];
  const res=await fetch(endpoint,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('Duel evidence unavailable');
  const triviaSource=read('trivia-permanent-awards.js');
  const triviaEndpoint=triviaSource.match(/https:\/\/[^']+\/rest\/v1\/arcade_trivia_awards\?[^']+/)[0];
  const triviaKey=triviaSource.match(/apikey:'([^']+)'/)[1];
  const triviaRows=[];
  // PostgREST caps page size; collect every page, including future years.
  for(let offset=0;;offset+=1000){
    const page=await fetch(triviaEndpoint.replace(/&order=[^&]+/,'')+'&order=verified_at.desc,type.asc,player.asc,date.asc&limit=1000&offset='+offset,{headers:{apikey:triviaKey},cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!page.ok)throw Error('Trivia evidence unavailable');
    const rows=await page.json();if(!Array.isArray(rows))throw Error('Invalid Trivia evidence');
    triviaRows.push(...rows);if(rows.length<1000)break;
  }
  const heroEndpoint=endpoint.replace('arcade_duel_permanent_awards','arcade_guy_night_permanent_awards');
  const heroRows=[];
  for(let offset=0;;offset+=1000){
    const response=await fetch(heroEndpoint+'?order=id.asc&limit=1000&offset='+offset,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('Guy Night evidence unavailable');
    const rows=await response.json();if(!Array.isArray(rows))throw Error('Invalid Guy Night evidence');heroRows.push(...rows);if(rows.length<1000)break;
  }
  const added=evaluate(ledger,await res.json(),new Date(),triviaRows,heroRows);
  if(added.length){ledger.awards.push(...added);fs.writeFileSync(file+'.divine.tmp',JSON.stringify(ledger,null,2)+'\n');fs.renameSync(file+'.divine.tmp',file);}
  console.log('New verified Divine completion and Guy Night awards:',added.length);
}
module.exports={evaluate};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
