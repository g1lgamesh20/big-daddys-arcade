const assert=require('node:assert/strict');
const {compareTrophies,trophyKey,trophyDetails,mount}=require('../trophy-hunter-compare.js');
const row=(id,type,player,name=type,extra={})=>({id,type,player,name,...extra});
const catalog={'daily_champion':{name:'Beat the Champion — Gold',emoji:'🥇',rarity:'common',description:'Beat the locked Daily Champion with an approved score.',note:'First place in iScored is separate.'},
 'daily_participation:5':{name:'Getting Started',rarity:'common'},'daily_participation:10':{name:'Dedicated Challenger',rarity:'rare'},
 'monthly_podium_1':{name:'Monthly Gold',emoji:'🥇',rarity:'legendary'},'olympic_champion':{name:'Olympic Champion',rarity:'legendary'},'secret_example':{name:'Mystery Earned',emoji:'❓',rarity:'rare',secret:true,description:'You found a mystery!',note:'DO NOT EXPOSE SECRET GOAL'},
 'trivia_attendance_7':{name:'Perfect Attendance',emoji:'📅',rarity:'uncommon'}};
const rows=[
 row('daily_champion:1:DON','daily_champion','DON'),row('daily_champion:2:DON','daily_champion','DON'),
 row('daily_champion:1:SPC','daily_champion','SPC'),row('daily_champion:1:SPC','daily_champion','SPC'),
 row('daily_participation:DON:5','daily_participation_milestone','DON'),
 row('daily_participation:SPC:5','daily_participation_milestone','SPC'),
 row('daily_participation:DON:10','daily_participation_milestone','DON'),
 row('gotm_champion:2026-11','gotm_champion','DON','Monthly Champion',{date:'2026-11-30'}),
 row('gotm_podium_1:2026-11:DON','gotm_podium_1','DON','Monthly Gold',{date:'2026-11-30'}),
 row('gotm_champion:2026-12','gotm_champion','SPC','Monthly Champion',{date:'2026-12-31'}),
 row('secret_example:SPC','secret_example','SPC'),row('trivia_attendance_7:DON','trivia_attendance_7','DON'),
 row('private_other:GPS','private_other','GPS'),null,{id:'missing-player'},row('olympic_champion:SPC:2025','olympic_champion','SPC','Olympic Champion'),
 row('olympic_champion:SPC:2026','olympic_champion','SPC','Olympic Champion')];
const countable=rows=>{const gold=new Set(rows.filter(a=>a?.type==='gotm_podium_1').map(a=>a.player+':'+String(a.date).slice(0,7)));return rows.filter(a=>a?.type!=='gotm_champion'||!gold.has(a.player+':'+String(a.date).slice(0,7)));};
const r=compareTrophies(rows,' don ','spc',catalog,countable);
assert.equal(r.leftTotal,6);assert.equal(r.rightTotal,6);assert.equal(r.leftPoints,25);assert.equal(r.rightPoints,52);
assert.deepEqual(r.shared.map(x=>x.key),['daily_champion','daily_participation:5','monthly_podium_1']);
assert.deepEqual(r.onlyLeft.map(x=>x.key),['daily_participation:10','trivia_attendance_7']);
assert.deepEqual(r.onlyRight.map(x=>x.key),['secret_example','olympic_champion']);
assert.equal(r.shared[0].leftCount,2);assert.equal(r.shared[0].rightCount,1);assert.equal(r.shared[0].leftPoints,2);assert.equal(r.shared[0].rightPoints,1);
assert.equal(r.onlyRight[1].rightCount,2);
assert.equal(r.leftTypes,5);assert.equal(r.rightTypes,5);
assert(!JSON.stringify(r).includes('private_other'));
const zero=compareTrophies(rows,'DON','BOB',catalog,countable);
assert.equal(zero.rightTotal,0);assert.equal(zero.rightPoints,0);assert.equal(zero.shared.length,0);assert.equal(zero.onlyLeft.length,5);
const swapped=compareTrophies(rows,'SPC','DON',catalog,countable);
assert.equal(swapped.leftTotal,r.rightTotal);assert.deepEqual(swapped.onlyLeft.map(x=>x.key),r.onlyRight.map(x=>x.key));
assert.equal(compareTrophies(rows,'DON','don',catalog,countable),null);
assert.equal(trophyKey(row('arcade_olympics_milestone:SPC:10','arcade_olympics_milestone','SPC')), 'arcade_olympics_milestone:10');
assert.equal(trophyKey(row('arcade_olympics_participation:SPC:2025','arcade_olympics_participation','SPC')), 'arcade_olympics_participation');
assert.equal(trophyKey(row('golden_encore:SPC:5','golden_encore_milestone','SPC')), 'golden_encore:5');
assert.equal(trophyKey(row('social_trash_talk:SPC:10','social_trash_talk','SPC')), 'social_trash_talk:10');

assert.deepEqual(trophyDetails('daily_champion',catalog),{heading:'How to earn it',description:'Beat the locked Daily Champion with an approved score.',note:'First place in iScored is separate.'});
assert.equal(trophyDetails('secret_example',catalog).heading,'Secret Trophy');
assert(!JSON.stringify(trophyDetails('secret_example',catalog)).includes('DO NOT EXPOSE'));
assert(!JSON.stringify(trophyDetails('never_give_up',{never_give_up:{description:'Hidden actual goal',secret:true}})).includes('Hidden actual goal'));
assert.equal(trophyDetails('easter_egg',{easter_egg:{description:"It's a Secret to Everybody."}}).description,"It's a Secret to Everybody.");
assert.equal(trophyDetails('legacy_road_trip_2026',{legacy_road_trip_2026:{legacy:true,description:'Attend the 2026 trip.'}}).heading,'How it was earned');
assert.match(trophyDetails('unknown',catalog).description,/not currently available/);
console.log('PASS: distinct trophy ownership, shared repeat counts, deduplication, monthly aliases, milestones, zero-trophy players, swap, secret/public isolation');

// Minimal DOM harness: exercises the real controller, not a separate mock renderer.
class Node {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.hidden=false;this.disabled=false;this.value='';this._text='';}
 set textContent(x){this._text=String(x);this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
 setAttribute(k,v){this.attributes[k]=String(v);}
 get options(){return this.children;}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
 fire(k){for(const fn of this.listeners[k]||[])fn();}
 focus(){doc.activeElement=this;}
 contains(n){return n===this||this.children.some(x=>x.contains(n));}
 querySelectorAll(q){const match=n=>q.startsWith('.')?(n.className||'').split(' ').includes(q.slice(1)):false;return this.children.flatMap(c=>[...(match(c)?[c]:[]),...c.querySelectorAll(q)]);}
 querySelector(q){const match=n=>q.startsWith('#')?n.id===q.slice(1):q==='[aria-pressed="true"]'?n.attributes['aria-pressed']==='true':false;for(const c of this.children){if(match(c))return c;const child=c.querySelector(q);if(child)return child;}return null;}
}
const doc={createElement:tag=>new Node(tag),activeElement:null};
const dialog=new Node(),button=new Node('button'),rankView=new Node(),panel=new Node();
const ids=['left','right','swap','results','filters','status','summary'];
for(const suffix of ids){const n=new Node(suffix==='left'||suffix==='right'?'select':'div');n.id='trophy-compare-'+suffix;panel.append(n);}
const get=id=>panel.querySelector('#trophy-compare-'+id);
globalThis.arcadePublicAchievementCatalog=catalog;globalThis.arcadeCountableAwards=countable;
globalThis.__arcadeVerifiedPlayerPass={source:'verified_session_restore',player:'SPC'};
(async()=>{
 const ctl=mount({button,rankView,panel,dialog,document:doc,readRoster:async()=>['DON','SPC','BOB']});
 ctl.setSnapshot(rows,[{player:'DON'},{player:'SPC'}]);
 button.fire('click');await Promise.resolve();await Promise.resolve();
 assert.equal(panel.hidden,false);assert.equal(rankView.hidden,true);
 assert.equal(get('left').value,'SPC');assert.equal(get('right').value,'DON');assert.match(get('summary').textContent,/52 PTS/);assert.match(get('summary').textContent,/25 PTS/);
 assert(get('left').options.some(x=>x.value==='BOB'));assert(get('right').options.find(x=>x.value==='SPC').disabled);
 assert.match(get('results').textContent,/SPC only/);assert.match(get('results').textContent,/Shared \(3\)/);assert.match(get('results').textContent,/DON only/);
 const trophy=key=>get('results').querySelectorAll('.trophy-compare-item-toggle').find(x=>x.dataset.trophyKey===key);
 let tile=trophy('daily_champion'),details=tile.parent.children[1];
 assert.equal(tile.attributes['aria-expanded'],'false');assert.equal(details.hidden,true);assert(!details.textContent.includes('Beat the locked'));
 tile.focus();tile.fire('click');assert.equal(tile.attributes['aria-expanded'],'true');assert.equal(details.hidden,false);
 assert.match(details.textContent,/How to earn it/);assert.match(details.textContent,/Beat the locked Daily Champion/);assert.match(details.textContent,/First place in iScored is separate/);
 ctl.markStale();tile=trophy('daily_champion');details=tile.parent.children[1];assert.equal(details.hidden,false);assert.equal(doc.activeElement,tile);
 tile.fire('click');assert.equal(details.hidden,true);assert.equal(tile.attributes['aria-expanded'],'false');
 const secret=trophy('secret_example');secret.fire('click');
 assert.match(secret.parent.children[1].textContent,/The exact unlock condition is intentionally hidden/);assert(!secret.parent.children[1].textContent.includes('DO NOT EXPOSE'));
 get('filters').children.find(x=>x.dataset.filter==='shared').fire('click');
 assert.match(get('results').textContent,/Shared \(3\)/);assert(!get('results').textContent.includes('only'));
 get('swap').fire('click');assert.equal(get('left').value,'DON');assert.equal(get('right').value,'SPC');
 get('right').value='BOB';get('right').fire('change');assert.match(get('summary').textContent,/0 trophy types/);
 ctl.markStale();assert.match(get('status').textContent,/Last verified snapshot/);
 ctl.setSnapshot(rows,[{player:'DON'},{player:'SPC'}]);assert.equal(get('right').value,'BOB');
 ctl.close();assert.equal(panel.hidden,true);assert.equal(rankView.hidden,false);
 console.log('PASS: comparison controller, verified-player default, roster, distinct picks, filters, swap, zero trophies, stale snapshot, expandable details, focus, secret protection, close');
})().catch(e=>{console.error(e);process.exitCode=1;});
