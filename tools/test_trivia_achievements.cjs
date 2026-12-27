const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const rows=[{type:'trivia_streak_7',player:'DON',date:'2026-12-22',verified_at:'2026-12-22T12:00:00Z'},{type:'trivia_correct_25',player:'FO',date:'2026-12-22',verified_at:'2026-12-22T12:00:00Z'}];
let requests=0;
const ctx={window:{},document:{getElementById:()=>({})},fetch:async(url,opts)=>{if(!url.includes('arcade_trivia_awards'))return {ok:false};requests++;assert(url.includes('select=type,player,date,verified_at'));assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>[...rows,rows[0],{...rows[0],type:'trivia_fake'}]};}};
vm.createContext(ctx);
vm.runInContext(read('trophy-points.js'),ctx);
vm.runInContext(read('duel-permanent-awards.js'),ctx);
vm.runInContext(read('trivia-permanent-awards.js'),ctx);
const catalog=ctx.window.arcadeTriviaAchievementCatalog;
assert.equal(catalog.length,13);assert.equal(catalog.find(a=>a[0]==='trivia_attendance_7')[2],'Perfect Attendance');assert.equal(new Set(catalog.map(a=>a[0])).size,13);
const script=read('script.js'),gallery=read('achievement-showcase.js'),index=read('index.html');
vm.runInContext(script.split('// Player stat cards:')[0],ctx);
vm.runInContext(gallery.slice(0,gallery.indexOf('  // These are discovery hints only;'))+'globalThis.entries=entries;globalThis.rarities=APPROVED_RARITY;})();',ctx);
for(const [id,,name,,rarity] of catalog){const e=ctx.entries.find(e=>e.id===id);assert(e);assert.equal(e.name,name);assert.equal(ctx.rarities[id],rarity);assert.equal(e.status,'live');}
assert.equal(new Set(ctx.entries.map(e=>e.id)).size,ctx.entries.length);
assert.equal(ctx.entries.length,Object.keys(ctx.rarities).length);
const mapping=gallery.slice(gallery.indexOf('  const uniqueAwards='),gallery.indexOf('  function progress('));
const one={window:ctx.window,awards:[],entries:ctx.entries};vm.createContext(one);vm.runInContext(mapping+'globalThis.unlocked=unlocked;',one);
(async()=>{
 const awards=await ctx.window.arcadeFetchTriviaAwards();assert.equal(awards.length,2);
 assert.equal(awards[0].id,'trivia_streak_7:DON');assert.equal(awards[1].name,'Arcade Scholar');
 one.awards=awards;assert(one.unlocked('DON',ctx.entries.find(x=>x.id==='trivia_streak_7')));assert(!one.unlocked('FO',ctx.entries.find(x=>x.id==='trivia_streak_7')));
 await ctx.window.arcadeFetchTriviaAwards();assert.equal(requests,1);ctx.window.arcadeInvalidateTriviaAwards();await ctx.window.arcadeFetchTriviaAwards();assert.equal(requests,2);
 assert(script.includes('window.arcadeFetchTriviaAwards?.()')); // Shared award refresh now serves multiple views.
 assert.equal((index.match(/Array.isArray\(triviaAwards\)/g)||[]).length,2);
 assert(gallery.includes('arcadeFetchTriviaAwards'));
 const rankCode=script.slice(script.indexOf('  function rankPlayers('),script.indexOf('  function playerButton('));
 vm.runInContext(rankCode+'globalThis.rankPlayers=rankPlayers;',ctx);
 const ranks=ctx.rankPlayers(awards);assert.equal(ranks.length,2);assert.deepEqual(Array.from(ranks,r=>[r.player,r.points,r.rank]),[['FO',5,1],['DON',2,2]]);
 console.log('PASS: 13 catalog milestones, rarity consistency, permanent trophy mapping, deduplication, live catalog state, read-only projection, inbox/Hub/profile/Trophy Hunters integration.');
})().catch(e=>{console.error(e);process.exitCode=1;});
