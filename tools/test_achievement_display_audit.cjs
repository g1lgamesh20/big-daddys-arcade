// Offline regression: verified ledger mapping, game-less awards, monthly alias.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const script=read('script.js'),gallery=read('achievement-showcase.js');
const ctx={window:{},document:{getElementById:()=>({})}};
vm.createContext(ctx);
vm.runInContext(script.split('// Player stat cards:')[0],ctx);
for(const p of ['trophy-points.js','duel-permanent-awards.js','trivia-permanent-awards.js'])vm.runInContext(read(p),ctx);
vm.runInContext(gallery.slice(0,gallery.indexOf('  // These are discovery hints only;'))+'globalThis.entries=entries;})();',ctx);
assert.equal(new Set(ctx.entries.map(e=>e.id)).size,ctx.entries.length);
const ledger=JSON.parse(read('verified-challenge-awards.json')).awards;
assert.equal(new Set(ledger.map(a=>a.id)).size,ledger.length);
const mapping=gallery.slice(gallery.indexOf('  const uniqueAwards='),gallery.indexOf('  function progress('));
const one={window:ctx.window,awards:[],entries:ctx.entries};
vm.createContext(one);vm.runInContext(mapping+'globalThis.unlocked=unlocked;',one);
for(const a of ledger){if(a.type==='gotm_champion')continue;one.awards=[a];assert(ctx.entries.some(e=>one.unlocked(a.player,e)),a.id);}
const pong=ctx.entries.find(e=>e.id==='secret_pong_perfection');
assert(pong && pong.status==='live' && pong.category==='special');
one.awards=[];assert(!one.unlocked('DON',pong));
one.awards=[{id:'secret_pong_perfection:DON',type:'secret_pong_perfection',player:'DON',date:'2026-12-15'}];
assert(one.unlocked('DON',pong));assert(!one.unlocked('FO',pong));
const base={player:'TEST',date:'2026-12-01',event_month:'2026-12'};
const champion={...base,id:'champ',type:'gotm_champion',game:'Test'};
const gold={...base,id:'gold',type:'gotm_podium_1',game:'Test'};
const social={player:'TEST',id:'social_give_props:TEST:1',type:'social_give_props',date:'2026-12-05'};
const other={...champion,id:'old',event_month:'2026-11',date:'2026-11-01'};
const fixtures=[champion,gold,social,other];
assert.deepEqual(Array.from(ctx.window.arcadeCountableAwards(fixtures),a=>a.id),['gold','social_give_props:TEST:1','old']);
const loop=script.slice(script.indexOf('    const counts={}, monthly={}, detail={}'),script.indexOf('    // Count only verified Daily participation days'));
const profile={window:ctx.window,data:{awards:fixtures}};vm.createContext(profile);
vm.runInContext(loop+'globalThis.result={detail,monthly};',profile);
assert.equal(profile.result.monthly.TEST,2);
assert.deepEqual(Array.from(profile.result.detail.TEST,a=>a.id),['gold','social_give_props:TEST:1','old']);
const rankCode=script.slice(script.indexOf('  function rankPlayers('),script.indexOf('  function playerButton('));
vm.runInContext(rankCode+'globalThis.rankPlayers=rankPlayers;',ctx);
const ranks=ctx.rankPlayers([...fixtures,social,{...social,player:'A',id:'social_give_props:A:1'},{...social,player:'B',id:'social_give_props:B:1'}]);
assert.deepEqual(Array.from(ranks,r=>[r.player,r.count,r.rank]),[['TEST',3,1],['A',1,2],['B',1,2]]);
assert(ranks[0].points>ranks[1].points);assert.equal(ranks[1].points,ranks[2].points);
assert.equal(ctx.rankPlayers(ledger).reduce((n,p)=>n+p.count,0),ctx.window.arcadeCountableAwards(ledger).length);
console.log('PASS: catalog IDs, all ledger mappings, optional game, monthly alias, duplicate ID, competition rank');

// Run the real gallery renderer with lightweight DOM doubles to verify
// featured Platinum ordering and preserve the selected category / ownership filters.
const featuredDraw=gallery.slice(gallery.indexOf('  function draw(){'),gallery.indexOf("  let verifiedWelcomePlayer="));
const element=(tag,klass,text)=>({tag,klass,text,children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}});
const divineIds=Array.from(ctx.entries.filter(e=>e.category==='divine'&&e.status!=='retired'),e=>e.id);
const featuredId='divine_platinum';
const expected=[featuredId,...divineIds.filter(id=>id!==featuredId)];
const fixture={entries:ctx.entries,CATEGORIES:[{id:'divine',name:'Divine Artifacts'},{id:'daily',name:'Daily Challenge'}],gallery:element('div'),summary:{},selected:null,roomMode:false,category:'all',deepEntryId:null,deepAward:null,uniqueAwards:()=>[],updateRoomButton:()=>{},el:element,createTile:e=>e.id,unlocked:(player,e)=>fixture.owned.has(e.id),owned:new Set()};
vm.createContext(fixture);vm.runInContext(featuredDraw+'globalThis.renderGallery=draw;',fixture);
const shown=()=>fixture.gallery.children[0].children[1].children;
fixture.renderGallery();assert.deepEqual(Array.from(shown()),expected);
fixture.category='divine';fixture.selected='DON';fixture.renderGallery();assert.deepEqual(Array.from(shown()),expected);
fixture.roomMode=true;fixture.owned=new Set([divineIds.find(id=>id!==featuredId),featuredId]);fixture.renderGallery();assert.equal(shown()[0],featuredId);assert.equal(shown().length,2);
fixture.owned.delete(featuredId);fixture.renderGallery();assert.equal(shown().length,1);assert(!shown().includes(featuredId));
fixture.roomMode=false;fixture.category='daily';fixture.renderGallery();assert(!shown().includes(featuredId));
console.log('PASS: Divine Platinum first in gallery and earned room; other category and ownership filters unchanged');

// Event-specific participation and streak tiles now belong to their own challenge.
for(const e of ctx.entries){
 if(/^(daily|thursday|monthly)_(participation|streak):/.test(e.id))assert.equal(e.category,e.id.split('_')[0],e.id);
 if(/^social_(give_props|trash_talk):/.test(e.id)){
  assert.match(e.description,/Up to three qualifying/);
  if(e.kind==='social_give_props')assert.match(e.description,/positive or negative/);
 }
}
assert(!ctx.entries.some(e=>e.category==='participation'));
assert.equal(ctx.entries.find(e=>e.id==='divine_season_master_of_ages').category,'divine');
