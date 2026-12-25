const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../script.js'),'utf8');
const helpers=source.slice(source.indexOf('const guyNightBadgeMeta='),source.indexOf('// Player stat cards:'));
const body=helpers+source.slice(source.indexOf('const leaderboardBadgeMeta='),source.indexOf('function openLeaders()'));
function node(player){return {dataset:{leaderBadgePlayer:player},children:[],hidden:true,replaceChildren(){this.children=[];},append(x){this.children.push(x)},get childElementCount(){return this.children.length}}}
const groups=[node('DON'),node('FO'),node('SPC'),node('MAB')];
let now=Date.parse('2026-12-22T18:00:00Z'), failDog=false, failDuel=false;
const future=new Date(now+1000).toISOString(),past=new Date(now-1000).toISOString();
const ctx={window:{addEventListener(){},arcadePerformanceBadgeMeta:{},arcadeFetchPerformanceBadges:async()=>new Map()},leadersAll:{querySelectorAll:()=>groups},leadersDialog:{hidden:false},document:{hidden:false,addEventListener(){},createElement(){return {setAttribute(k,v){this[k]=v}}}},Date:class extends Date{static now(){return now}},clearTimeout(){},setTimeout(){},setInterval(){},fetch:async url=>{if(url.endsWith('arcade_guy_night_badges'))return {ok:true,json:async()=>[{player:'MAB',badge:'late',active:true},{player:'FO',badge:'late',active:false}]};const duel=url.endsWith('active_badges');return {ok:duel?!failDuel:!failDog,json:async()=>duel?[{player:'DON',badge:'gladiator',expires_at:future},{player:'DON',badge:'gladiator',expires_at:future},{player:'FO',badge:'ghost',expires_at:past},{player:'SPC',badge:'warrior',expires_at:future},{player:'MAB',badge:'constructor',expires_at:future}]:[{player:'don',active:true},{player:'FO',active:false}]}}};
vm.createContext(ctx);vm.runInContext(body,ctx);
(async()=>{await vm.runInContext('refreshLeaderboardBadges()',ctx);
assert.deepEqual(groups.map(g=>g.children.map(x=>x.textContent)),[['⚔️','🐕'],[],['🛡️'],['🐌']]);
assert.equal(groups[0].children[0]['aria-label'],'The Gladiator');
assert.equal(groups[1].hidden,true);
now+=1200;vm.runInContext('renderLeaderboardBadges()',ctx);
assert.deepEqual(groups.map(g=>g.children.map(x=>x.textContent)),[['🐕'],[],[],['🐌']]);
failDog=true;await vm.runInContext('refreshLeaderboardBadges()',ctx);assert.deepEqual(groups.map(g=>g.children.map(x=>x.textContent)),[[],[],[],['🐌']]);
ctx.leadersDialog.hidden=true;failDog=false;await vm.runInContext('refreshLeaderboardBadges()',ctx);assert.deepEqual(groups.map(g=>g.children.map(x=>x.textContent)),[[],[],[],['🐌']]);
console.log('Leaderboard badge tests passed');})().catch(e=>{console.error(e);process.exitCode=1});
