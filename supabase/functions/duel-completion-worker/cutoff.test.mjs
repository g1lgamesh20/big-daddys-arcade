import assert from "node:assert/strict";
import {test} from "node:test";
import {cutoffState,sameEvidence} from "./cutoff.ts";
import {completedRoast} from "./roast.ts";
import {firstEligible} from "./verification.ts";
const deadline="2026-12-11T05:00:00Z",end=Date.parse(deadline),a={id:"393098",score:11400},b={id:"393097",score:200};
test("two scores resolve immediately including after cutoff when approved late",()=>{
 for(const now of [end-1,end,end+999])assert.equal(cutoffState(a,b,deadline,now),"played");
});
test("no incomplete duel can resolve before cutoff, even with confirmation",()=>{
 for(const [x,y] of [[a,null],[null,b],[null,null]])assert.equal(cutoffState(x,y,deadline,end-1,true),"awaiting-scores");
});
test("absence of approved scores at cutoff requires explicit queue review",()=>{
 for(const [x,y] of [[a,null],[null,b],[null,null]])assert.equal(cutoffState(x,y,deadline,end),"cutoff-review-required");
});
test("confirmed one-sided and double no-show incl valid zero score",()=>{
 assert.equal(cutoffState({id:"1",score:0},null,deadline,end,true),"opponent_no_show");
 assert.equal(cutoffState(null,b,deadline,end,true),"challenger_no_show");
 assert.equal(cutoffState(null,null,deadline,end,true),"double_no_show");
});
test("stale evidence is rejected including changed score or ID",()=>{
 assert.equal(sameEvidence(a,{...a}),true);assert.equal(sameEvidence(a,{id:a.id,score:0}),false);
 assert.equal(sameEvidence(null,a),false);assert.equal(sameEvidence(null,null),true);
 assert.equal(sameEvidence(a,{id:"2",score:a.score}),false);
});
test("invalid evidence fails closed",()=>{
 assert.throws(()=>cutoffState({id:"undefined",score:10},null,deadline,end,true));
 assert.throws(()=>cutoffState({id:"42",score:-1},null,deadline,end,true));
});
const sample={duel_id:"c1d4c7d9-b721-4029-aba0-c0ee9a7da0f1",event_key:"duel-public:c1d4c7d9-b721-4029-aba0-c0ee9a7da0f1:completed",event_type:"completed",challenger_name:"FO",opponent_name:"RDG",game_name:"Angler Dangler",push_claimed_at:null,push_delivered_at:null};
test("existing played announcement stays identical",async()=>{
 const r=await completedRoast({...sample,resolution_type:"played",challenger_score:11400,opponent_score:200,winner_name:"FO"});
 assert.equal(r.body,"FO TALKED THE TALK AND WALKED THE WALK! RDG GOES DOWN AT Angler Dangler! FO: 11,400 | RDG: 200.");
});
test("no-show announcement distinguishes legitimate scorer, no fake zero",async()=>{
 const r=await completedRoast({...sample,resolution_type:"opponent_no_show",challenger_score:11400,opponent_score:null,winner_name:"FO"});
 assert.match(r.body,/FO BEATS THE GHOST/);assert.match(r.body,/RDG did not submit/);assert.doesNotMatch(r.body,/RDG: 0/);
 const s=await completedRoast({...sample,resolution_type:"challenger_no_show",challenger_score:null,opponent_score:0,winner_name:"RDG"});
 assert.match(s.body,/RDG BEATS THE GHOST/);assert.match(s.body,/RDG: 0/);
 const t=await completedRoast({...sample,resolution_type:"double_no_show",challenger_score:null,opponent_score:null,winner_name:null});
 assert.match(t.body,/DOUBLE GHOSTED/);assert.match(t.body,/No winner/);
 await assert.rejects(()=>completedRoast({...sample,resolution_type:"double_no_show",challenger_score:10,opponent_score:null,winner_name:null}));
 await assert.rejects(()=>completedRoast({...sample,challenger_score:10,opponent_score:null,winner_name:"FO"}));
});
test("original submission deadline is exclusive and first attempt wins",()=>{
 const rows=[{id:"1",name:"FO",game:50217,score:10,date:"2026-12-11T04:55:00Z"},{id:"2",name:"FO",game:50217,score:99,date:"2026-12-11T04:59:59Z"},{id:"3",name:"RDG",game:50217,score:5,date:"2026-12-11T05:00:00Z"}];
 assert.deepEqual(firstEligible(rows,"FO",50217,"2026-12-04T01:57:20Z",deadline),{id:"1",score:10});
 assert.equal(firstEligible(rows,"RDG",50217,"2026-12-04T01:57:20Z",deadline),null);
});