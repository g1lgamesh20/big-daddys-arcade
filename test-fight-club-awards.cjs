const assert=require('node:assert/strict');global.window={};require('./fight-club-awards.js');
const rows=Array.from({length:50},(_,i)=>({week:new Date(Date.UTC(2026,11,17+i*91)).toISOString().slice(0,10),record:{status:'completed',participants:['DON',...(i===2?[]:['SPC'])],winners:i<25?['DON']:['SPC']}}));
const awards=window.arcadeDeriveFightClubAwards([...rows,rows[0],{week:'2026-12-24',record:{status:'open',participants:['SPC'],winners:[]}}]);
const has=(p,t)=>awards.some(a=>a.player===p&&a.type===t);
assert(has('DON','fight_club_participation_50'));assert(has('DON','fight_club_streak_20'));assert(has('DON','fight_club_victory_25'));assert(has('SPC','legacy_fight_club_2026'));assert(!has('SPC','fight_club_participation_50'));assert(has('SPC','fight_club_streak_3'));
const short=window.arcadeDeriveFightClubAwards(rows.slice(0,4));assert(!short.some(a=>a.player==='SPC'&&a.type==='fight_club_streak_3'));assert.equal(awards.length,new Set(awards.map(a=>a.id)).size);
assert(!window.arcadeDeriveFightClubAwards([{...rows[0],record:{...rows[0].record,status:'open'}}]).length);
console.log('Fight Club milestone, streak, correction, debut and dedup tests passed');

const replayRows=[{week:'2026-12-17',record:{status:'completed',participants:['DON','SPC'],winners:['DON'],bonus_rounds:[{status:'completed',participants:['SPC','FO'],winners:['FO']},{status:'completed',participants:['SPC','FO'],winners:['SPC']},{status:'open',participants:['DON','MAB']}]}},{week:'2027-03-18',record:{status:'completed',participants:['SPC','FO'],winners:['SPC'],bonus_rounds:[{status:'completed',participants:['SPC','FO'],winners:['FO']}]}}];
const replayAwards=window.arcadeDeriveFightClubAwards(replayRows);
assert.deepEqual(replayAwards.filter(a=>a.type==='fight_club_second_wind').map(a=>[a.player,a.date]).sort(),[['FO','2026-12-17'],['SPC','2026-12-17']]);
assert(!replayAwards.some(a=>a.player==='FO'&&a.type==='fight_club_victory'));assert(!replayAwards.some(a=>a.player==='MAB'));assert(!replayAwards.some(a=>a.type==='fight_club_participation_5'));
console.log('Second Wind: first completed bonus round only, no duplicate or bonus victory');

const fellowship={week:'2026-12-17',record:{status:'attendance_only',christmas_fellowship_attendees:['FO','FO','MAB']}};
const fellowshipAwards=window.arcadeDeriveFightClubAwards([fellowship,fellowship,{...fellowship,week:'2026-12-24'}]);
assert.deepEqual(fellowshipAwards.map(a=>[a.player,a.type]),[['FO','legacy_christmas_fellowship_2026'],['MAB','legacy_christmas_fellowship_2026']]);
assert(!window.arcadeDeriveFightClubAwards([{week:'2026-12-17',record:{status:'completed',participants:['DON'],winners:['DON']}}]).some(a=>a.type==='legacy_christmas_fellowship_2026'));
console.log('Christmas Fellowship award independent of competition and date restricted');
