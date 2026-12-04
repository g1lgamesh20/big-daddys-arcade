import test from "node:test";
import assert from "node:assert/strict";
import {completedRoast} from "./roast.ts";
const id="00000000-0000-4000-8000-000000000123";
const event={event_key:`duel-public:${id}:completed`,event_type:"completed",duel_id:id,
 challenger_name:"FO",opponent_name:"RDG",game_name:"Angler Dangler",
 challenger_score:11400,opponent_score:200,winner_name:"FO",
 push_delivered_at:null,push_claimed_at:null};
test("completed event yields deterministic winner announcement",async()=>{
 const a=await completedRoast(event);
 assert.deepEqual(a,await completedRoast(event));
 assert.equal(a.outcome,"challenger_win");
 assert.match(a.body,/11,400/);
 assert.equal(a.event_key,event.event_key);
});
test("backfire and tie use correct outcome",async()=>{
 assert.equal((await completedRoast({...event,challenger_score:1,opponent_score:2,winner_name:"RDG"})).outcome,"opponent_win");
 assert.equal((await completedRoast({...event,challenger_score:2,opponent_score:2,winner_name:null})).outcome,"tie");
});
test("rejects wrong winner, event, and delivered copy",async()=>{
 for(const patch of [{winner_name:"RDG"},{event_type:"accepted"},{push_delivered_at:"2026-12-11T14:00:00Z"},{push_claimed_at:"2026-12-11T14:00:00Z"},{challenger_score:null}]){
  await assert.rejects(completedRoast({...event,...patch}));
 }
});
