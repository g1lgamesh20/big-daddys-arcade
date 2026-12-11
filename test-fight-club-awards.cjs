const assert=require('node:assert/strict');global.window={};require('./fight-club-awards.js');
const rows=Array.from({length:50},(_,i)=>({week:new Date(Date.UTC(2026,11,17+i*91)).toISOString().slice(0,10),record:{status:'completed',participants:['DON',...(i===2?[]:['SPC'])],winners:i<25?['DON']:['SPC']}}));
const awards=window.arcadeDeriveFightClubAwards([...rows,rows[0],{week:'2026-12-24',record:{status:'open',participants:['SPC'],winners:[]}}]);
const has=(p,t)=>awards.some(a=>a.player===p&&a.type===t);
assert(has('DON','fight_club_participation_50'));assert(has('DON','fight_club_streak_20'));assert(has('DON','fight_club_victory_25'));assert(has('SPC','legacy_fight_club_2026'));assert(!has('SPC','fight_club_participation_50'));assert(has('SPC','fight_club_streak_3'));
const short=window.arcadeDeriveFightClubAwards(rows.slice(0,4));assert(!short.some(a=>a.player==='SPC'&&a.type==='fight_club_streak_3'));assert.equal(awards.length,new Set(awards.map(a=>a.id)).size);
assert(!window.arcadeDeriveFightClubAwards([{...rows[0],record:{...rows[0].record,status:'open'}}]).length);
console.log('Fight Club milestone, streak, correction, debut and dedup tests passed');
