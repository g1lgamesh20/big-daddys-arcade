const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const gallery=read('achievement-showcase.js');
const ctx={window:{},document:{getElementById:()=>({})}};
vm.createContext(ctx);vm.runInContext(read('script.js').split('// Player stat cards:')[0],ctx);
vm.runInContext(read('duel-permanent-awards.js'),ctx);vm.runInContext(read('trivia-permanent-awards.js'),ctx);
ctx.window.arcadeTrophyPoints=require('../trophy-points.js');
vm.runInContext(gallery.slice(0,gallery.indexOf('  // Public, read-only achievement descriptions'))+'globalThis.entries=entries;globalThis.APPROVED_RARITY=APPROVED_RARITY;})();',ctx);
ctx.window.arcadePublicAchievementCatalog=Object.fromEntries(ctx.entries.map(e=>[e.id,{category:e.category,rarity:ctx.APPROVED_RARITY[e.id]}]));
Object.assign(ctx,{awards:[],plays:[],history:{},goldState:{},ledgerReady:true,progressSnapshot:null,socialProgress:null,competitiveProgress:null});
vm.runInContext(gallery.slice(gallery.indexOf('  const uniqueAwards='),gallery.indexOf('  let celebrationTimer='))+'globalThis.progress=progress;globalThis.progressSpec=progressSpec;',ctx);
const entry=id=>ctx.entries.find(e=>e.id===id),p=id=>ctx.progress('DON',entry(id));
const tracked=ctx.entries.filter(e=>ctx.progressSpec(e));
assert(tracked.length>=100,'Measurable milestone coverage: '+tracked.length);
assert.equal(ctx.progressSpec(entry('monthly_podium_1')),null,'Rank is not a cumulative target');
assert.equal(ctx.progressSpec(entry('secret_props_machine')),null,'Secret requirement remains undisclosed');
assert.equal(ctx.progressSpec(entry('never_give_up')),null,'Hidden condition remains hidden');
assert.equal(p('social_trash_talk:10').n,null,'Unavailable evidence is not zero');
ctx.socialProgress={DON:{social_trash_talk:7,social_give_props:11}};
assert.equal(p('social_trash_talk:10').n,7);
assert.equal(p('social_give_props:25').n,11);
assert.equal(ctx.progress('VJG',entry('social_trash_talk:10')).n,0,'A successful full feed with no activity is zero');
ctx.awards=[{id:'social_trash_talk:DON:10',type:'social_trash_talk',player:'DON',date:'2026-12-25',milestone:10}];
assert.equal(p('social_trash_talk:10').n,10,'Permanently earned milestones never fall below completion');
ctx.competitiveProgress={DON:{duel_wins:3,duel_plays:8,duel_streak:2,trivia_correct:6,trivia_streak:4,trivia_attendance:5,trivia_attendance_weeks:1,trivia_perfect_weeks:1,trivia_participation:9,trivia_year_days:9,trivia_years:2,trivia_birthday:0}};
for(const [id,n,target] of [['duel_five_wins',3,5],['duel_seasoned',8,10],['duel_roll',2,3],['divine_god_of_war',3,100],['trivia_correct_25',6,25],['trivia_streak_5',4,5],['trivia_attendance_7',1,1],['trivia_attendance_weeks_12',1,12],['trivia_attendance_180',5,180],['trivia_perfect_weeks_4',1,4],['trivia_participation_100',9,100],['trivia_year_360',9,360],['trivia_year_platinum',2,5],['trivia_birthday',0,1]]){assert.equal(p(id).n,n,id);assert.equal(p(id).target,target,id);}
ctx.progressSnapshot=JSON.parse(read('trophy-progress.json'));
assert.equal(p('personal_best_milestone:10').n,ctx.progressSnapshot.players.DON.personal_best_milestone);
assert.equal(p('divine_father_time').n,ctx.progressSnapshot.players.DON.divine_father_time);
assert.equal(p('holiday_milestone:5').n,ctx.progressSnapshot.players.DON.holiday_milestone);
delete ctx.progressSnapshot.targets.divine_grandmaster;
assert.equal(p('divine_grandmaster').n,null);
ctx.progressSnapshot.targets.divine_grandmaster=200;ctx.progressSnapshot.players.DON.divine_grandmaster=190;
assert.equal(p('divine_grandmaster').target,200);assert.equal(p('divine_grandmaster').n,190);
ctx.history=JSON.parse(read('unified-achievement-history.json'));
assert.equal(p('divine_daily_500').n,ctx.history.players.DON.participation.daily);
assert.equal(p('divine_unbroken').n,ctx.history.players.DON.longest_verified_streaks.daily);
assert.equal(p('daily_champion_mastery:5').n,ctx.history.players.DON.championships.daily);
ctx.awards=[2027,2028,2030].map(y=>({id:'legacy_trophy_hunter_of_the_year:DON:'+y,type:'legacy_trophy_hunter_of_the_year',player:'DON',date:y+'-12-31',event_year:y}));
assert.equal(p('divine_season_master_of_ages').n,3);assert.equal(p('season_defending_champion').n,2);
assert.equal(p('divine_platinum').target,ctx.entries.filter(e=>e.status==='live'&&!['legacy','divine','season'].includes(e.category)).length);
vm.runInContext(read('fight-club-awards.js'),ctx);
ctx.window.arcadeDeriveFightClubAwards([
 {week:'2026-01-01',record:{status:'completed',participants:['DON'],winners:['DON']}},
 {week:'2026-02-01',record:{status:'completed',participants:['DON'],winners:[]}},
 {week:'2026-03-01',record:{status:'completed',participants:['SPC'],winners:['SPC']}},
 {week:'2026-04-01',record:{status:'completed',participants:['DON'],winners:['DON']}}
]);
assert.equal(p('fight_club_participation_5').n,3);assert.equal(p('fight_club_streak_3').n,2);assert.equal(p('fight_club_victory_3').n,2);
assert(gallery.includes("setAttribute('role','progressbar')"));
console.log('PASS:',tracked.length,'display-only progress trackers, exact count sources, no secrets/rank leakage, full earned bars, unavailable data, Season careers, verified history, dynamic coverage and Fight Club longest streak');
