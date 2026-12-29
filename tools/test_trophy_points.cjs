const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const points=require('../trophy-points.js'),{loadRanker}=require('./capture_trophy_hunter_ranks.cjs');
const ctx=loadRanker(),catalog=ctx.window.arcadePublicAchievementCatalog,countable=ctx.window.arcadeCountableAwards;
assert.deepEqual(points.VALUES,{common:1,uncommon:2,rare:5,epic:10,legendary:15,divine:25,legacy:3});assert.equal(points.valueForKey('divine_platinum',catalog),50);
assert.deepEqual(Object.keys(catalog).filter(k=>points.valueForKey(k,catalog)===50),['divine_platinum']);
assert.equal(points.valueForKey('trivia_year_platinum',catalog),25);
assert.equal(points.valueForKey('divine_golden_god',catalog),25);assert.equal(points.valueForKey('legacy_road_trip_2026',catalog),3);
assert.equal(points.valueForKey('trivia_attendance_7',catalog),2);
for(const [key,meta] of Object.entries(catalog)){assert.equal(meta.points,points.valueForKey(key,catalog));}
// Every scored rarity needs a complete color token, or CSS var() makes trophy borders disappear.
const trophyCss=fs.readFileSync(path.resolve(__dirname,'../style.css'),'utf8');
assert(!trophyCss.includes('[data-achievement-id="trivia_year_platinum"]'),"Only Divine Platinum may use the extra-large Platinum tile styling");
for(const rarity of Object.keys(points.VALUES)){
 const declarations=[...trophyCss.matchAll(/\.achievement-tile\.achievement-rarity-([\w-]+)\s*\{([^}]+)\}/g)].filter(m=>m[1]===rarity).map(m=>m[2]);
 assert(declarations.some(d=>/--rarity:\s*#[0-9a-f]{6}\b/i.test(d)&&/--rarity-rgb:\s*\d+\s*,\s*\d+\s*,\s*\d+/.test(d)),`Missing trophy color variables for ${rarity}`);
}
assert.match(trophyCss,/\.achievement-tile\.achievement-rarity-uncommon\{--rarity:#ff6ed2;--rarity-rgb:255,110,210\}/);
const row=(type,player,id)=>({type,player,id});
const sample=[row('divine_platinum','DON','divine_platinum:DON'),row('divine_golden_god','SPC','divine_golden_god:SPC'),row('divine_daily_500','SPC','divine_daily_500:SPC'),row('duel_issue','FO','duel_issue:FO'),row('duel_issue','FO','duel_issue:FO')];
const ranks=points.rankPlayers(sample,catalog,countable);
assert.deepEqual(ranks.map(r=>[r.player,r.points,r.count,r.rank]),[['DON',50,1,1],['SPC',50,2,1],['FO',1,1,3]]);
const monthly=[{type:'gotm_champion',player:'DON',id:'a',event_month:'2026-11'},{type:'gotm_podium_1',player:'DON',id:'b',event_month:'2026-11'},{type:'gotm_podium_1',player:'DON',id:'c',event_month:'2026-12'}];
const rank=points.rankPlayers(monthly,catalog,countable)[0];assert.equal(rank.count,2);assert.equal(rank.points,2*points.valueForKey('monthly_podium_1',catalog));
assert.throws(()=>points.rankPlayers([row('future_unknown','DON','future_unknown:DON')],catalog,countable),/missing from point catalog/);
const ledger=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../verified-challenge-awards.json'),'utf8')).awards;
const live=points.rankPlayers(ledger,catalog,countable);
assert(live.length>0&&live.every(r=>r.points>=r.count));
assert.equal(live.reduce((n,r)=>n+r.count,0),countable(ledger).length);
const compare=require('../trophy-hunter-compare.js').compareTrophies(ledger,'DON','SPC',catalog,countable);
assert.equal(compare.leftPoints,live.find(r=>r.player==='DON').points);assert.equal(compare.rightPoints,live.find(r=>r.player==='SPC').points);
assert.equal(compare.onlyLeft.reduce((n,r)=>n+r.leftPoints,0)+compare.shared.reduce((n,r)=>n+r.leftPoints,0),compare.leftPoints);
assert.equal(compare.onlyRight.reduce((n,r)=>n+r.rightPoints,0)+compare.shared.reduce((n,r)=>n+r.rightPoints,0),compare.rightPoints);
console.log('PASS: approved point schedule, Platinum exception, point-only ties, repeatable wins, alias and duplicate safeguards, actual ledger mapping, shared scorer and group totals');
