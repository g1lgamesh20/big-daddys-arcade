const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../duel-arena.js'),'utf8');
const code=src.replace(/^import .*?;\n/,'').replace(/export function /g,'function ');
const ctx={};vm.createContext(ctx);vm.runInContext(code+';globalThis.api={groupDuelEvents,matchModel,headToHead};',ctx);
const {groupDuelEvents,matchModel,headToHead}=ctx.api;
const a={duel_id:'fixture-a',challenger_name:'FO',opponent_name:'RDG',game_name:'Test'};
const issue={...a,event_type:'issued',occurred_at:'2026-01-01'};
const accepted={...a,event_type:'accepted',occurred_at:'2026-01-02'};
const completed={...a,event_type:'completed',occurred_at:'2026-01-03',challenger_score:0,opponent_score:5,winner_name:'RDG',resolution_type:'played'};
assert.equal(groupDuelEvents([completed,issue,accepted]).length,1);
assert.equal(groupDuelEvents([issue,accepted,completed])[0],completed);
assert.equal(matchModel(completed).challengerScore,0);
assert.equal(matchModel(completed).winner,'RDG');
assert.equal(matchModel(accepted).mode,'accepted');
assert.equal(matchModel(completed,[{duel_id:'fixture-a',player:'RDG',badge:'gladiator'}]).opponentBadge,'gladiator');
assert.equal(matchModel(completed,[{duel_id:'other',player:'RDG',badge:'gladiator'}]).opponentBadge,undefined);
assert.equal(headToHead([issue,accepted,completed],'FO','RDG').bw,1);
assert.equal(headToHead([{...completed,winner_name:null}], 'FO','RDG').draw,1);
console.log('PASS: event grouping, result score zero, pending/accepted status, current badge linkage, head-to-head and draw');
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.classes=new Set();this.classList={toggle:(key,enabled)=>enabled?this.classes.add(key):this.classes.delete(key)};}
 setAttribute(k,v){this[k]=v;} removeAttribute(k){delete this[k];}
 append(...nodes){this.children.push(...nodes);} replaceChildren(...nodes){this.children=nodes;}
 addEventListener(){}
}
const doc={createElement:tag=>new Node(tag)};
ctx.document=doc;ctx.window={arcadeShowGameMarquee(){}};
vm.runInContext('globalThis.createArena=makeDuelArena;',ctx);
const arena=ctx.createArena(doc);
const stage=arena.element.children[1],left=stage.children[0],right=stage.children[2];
arena.update({challenger:'DON',opponent:'VJG',game:'Zookeeper',gameId:'3'});
assert.equal(left.children[0].children[1].src,'./player-portraits/DON.png');
assert.equal(right.children[0].children[1].src,'./player-portraits/VJG.png');
arena.update({mode:'completed',challenger:'FO',opponent:'RDG',winner:'RDG',game:'Test',gameId:'4',challengerScore:0,opponentScore:5,challengerBadge:'warrior'});
assert.equal(left.children[4].textContent,'0');
assert.equal(left.children[3].textContent,'🛡️ Valiant Warrior');
assert.equal(right.classes.has('duel-winner'),true);
arena.update({challenger:'DON',opponent:'../../unknown',game:''});
assert.equal(right.children[0].children[1].hidden,true);
assert.equal(right.children[0].children[0].hidden,false);
assert.equal(right.classes.has('duel-winner'),false);
console.log('PASS: portrait mapping, unknown portrait fallback, victory styling, actual zero score and badge labels');
assert.equal(arena.opponentSlot,right.children[0]);
assert.equal(arena.gameSlot,arena.element.children[2]);
console.log('PASS: embedded picker slots expose the existing portrait frame and Battleground panel');
const snap={mode:'accepted',challenger:'FO',opponent:'RDG',game:'Test',gameId:'4',hasSnapshot:true,challengerBest:100,opponentBest:200,challengerLiveScore:0};
arena.update(snap);assert.equal(left.children[4].textContent,'0');assert.equal(left.children[6].textContent,'LOCKED STARTING BEST: 100');assert.match(left.children[7].textContent,/UNDERDOG.*FIRST VERIFIED SCORE/);assert.equal(left.classes.has('duel-current-leader'),true);assert.equal(left.classes.has('duel-winner'),false);assert.equal(right.children[4].textContent,'—');
arena.update({...snap,opponentLiveScore:5});assert.equal(right.classes.has('duel-current-leader'),true);assert.equal(left.classes.has('duel-current-leader'),false);arena.update({...snap,mode:'completed',winner:'RDG',challengerScore:0,opponentScore:5});assert.equal(right.classes.has('duel-winner'),true);assert.equal(right.classes.has('duel-current-leader'),false);arena.update({...snap,hasSnapshot:false,challengerLiveScore:null});assert.equal(left.children[6].textContent,'STARTING BEST NOT RECORDED');assert.equal(left.children[7].hidden,true);console.log('PASS: locked best, underdog, zero, provisional lead, final winner and missing snapshot');
