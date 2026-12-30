/* Exercise the actual Trophy Hunters controller with a minimal offline DOM. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const points=require('../trophy-points.js'),trend=require('../trophy-hunter-trends.js'),{loadRanker}=require('./capture_trophy_hunter_ranks.cjs');
class Node {
 constructor(){this.children=[];this.dataset={};this.attrs={};this.listeners={};this.hidden=false;this.disabled=false;this._text='';this.classList={toggle(){},add(){},remove(){}};}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,f){this.listeners[k]=f;}
 fire(k){this.listeners[k]?.({target:this});}
 focus(){}
 querySelectorAll(s){return s==='[data-trophy-ranking]'?controls:[];}
 querySelector(s){return nodes[s]||null;}
}
const ids=['section','podium','all','dialog','open','close','trend-note','mode-description','rank-view','compare'];
const nodes=Object.fromEntries(ids.map(id=>['#trophy-hunters-'+id,new Node()]));
nodes['#trophy-hunters-dialog'].hidden=true;
for(const id of ['#trophy-point-legend','#trophy-season-archive','#trophy-season-archive-list','#trophy-compare-toggle','.trophy-point-rules'])nodes[id]=new Node();
const controls=Object.keys(points.MODES).map(mode=>{const n=new Node();n.dataset.trophyRanking=mode;return n;});
const document={querySelector:s=>nodes[s]||null,createElement:()=>new Node(),body:new Node(),addEventListener(){}};
const actual=loadRanker().window,rows=[
 {id:'daily_champion:SPC',player:'SPC',type:'daily_champion',date:'2026-12-15'},
 {id:'daily_champion:DON',player:'DON',type:'daily_champion',date:'2026-12-15'},
 {id:'olympic_champion:DON:2026',player:'DON',type:'olympic_champion',date:'2026-04-01'},
 {id:'trivia_correct_1:VJG',player:'VJG',type:'trivia_correct_1',date:'2026-12-15'}
];
let refresh,compareMode;
const window={arcadeTrophyPoints:points,arcadeTrophyHunterTrends:{...trend,fetchDynamic:async()=>[]},arcadePublicAchievementCatalog:actual.arcadePublicAchievementCatalog,arcadeCountableAwards:actual.arcadeCountableAwards,arcadeReadFeed:async()=>({ok:true,json:async()=>({schema_version:1,awards:rows})}),arcadeTrophyHunterCompare:{mount:()=>({setSnapshot(){},setRankingMode(mode){compareMode=mode;},close(){}})},arcadeVisiblePoll:f=>{refresh=f;return {refresh:f};},addEventListener(){}};
const script=fs.readFileSync(require('node:path').join(__dirname,'../script.js'),'utf8'),start=script.indexOf('(function initTrophyHunters(){'),end=script.indexOf('})();',start)+5;
const ctx={window,document,fetch:async()=>({ok:true,json:async()=>({schema_version:1,first_season:2027,seasons:{}})})};vm.createContext(ctx);vm.runInContext(script.slice(start,end),ctx);
(async()=>{
 await refresh();
 const podium=nodes['#trophy-hunters-podium'],all=nodes['#trophy-hunters-all'],official=podium.textContent;
 assert(official.includes('DON')&&official.includes('SPC')&&official.includes('VJG'));
 assert(!official.includes((points.valueForKey('daily_champion',actual.arcadePublicAchievementCatalog)+15)+' PTS'));
 assert(controls.find(x=>x.dataset.trophyRanking==='competitive').attrs['aria-pressed']==='true');
 controls.find(x=>x.dataset.trophyRanking==='legacy').fire('click');
 assert(all.textContent.includes((points.valueForKey('daily_champion',actual.arcadePublicAchievementCatalog)+15)+' PTS'));assert.equal(podium.textContent,official);assert.equal(compareMode,'legacy');
 controls.find(x=>x.dataset.trophyRanking==='classic').fire('click');
 assert(all.textContent.includes('2 TROPHIES'));assert.equal(podium.textContent,official);assert.equal(compareMode,'classic');
 const attractSeason=window.arcadeReadAttractSeason();assert.equal(attractSeason.year,points.seasonYear());assert.equal(attractSeason.rows.length,0);assert.equal(podium.textContent,official);
 controls.find(x=>x.dataset.trophyRanking==='season').fire('click');
 assert(!all.textContent.includes('DON'));assert.equal(nodes['#trophy-season-archive'].hidden,false);assert.equal(compareMode,'season');
 nodes['#trophy-hunters-open'].fire('click');
 assert.equal(compareMode,'competitive');assert.equal(nodes['#trophy-hunters-dialog'].hidden,false);
 assert.equal(podium.textContent,official);
 console.log('PASS: actual four-mode controller, official podium invariant, Season archive and default comparison mode');
})().catch(e=>{console.error(e);process.exitCode=1;});
