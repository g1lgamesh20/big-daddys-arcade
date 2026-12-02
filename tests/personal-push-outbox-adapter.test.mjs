import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {toPersonalPushEnqueueArgs,enqueueVerifiedPersonalPushEvents,planVerifiedLedgerAchievement}=await import(
  "data:text/javascript,"+encodeURIComponent(source));
const cutoff="2026-12-01T00:00:00Z";
const event={event_key:"medal-trash-talk:comment:44",recipient_handle:"DON",
  kind:"medal_trash_talk",score_id:123,title:"Trash Talk!",body:"POD commented",
  target_url:"https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
  occurred_at:"2026-12-01T01:00:00Z",due_at:"2026-12-01T01:00:00Z"};
test("maps trusted event to exact service-only RPC arguments",()=>{
  const a=toPersonalPushEnqueueArgs(event,cutoff);
  assert.equal(a.p_recipient_handle,"DON");
  assert.equal(a.p_score_id,123);
  assert.equal(a.p_activation_cutoff,cutoff);
});
test("rejects historical, invalid, or off-site events",()=>{
  assert.equal(toPersonalPushEnqueueArgs({...event,occurred_at:"2026-11-30T01:00:00Z"},cutoff),null);
  assert.equal(toPersonalPushEnqueueArgs({...event,target_url:"https://example.com/"},cutoff),null);
  assert.equal(toPersonalPushEnqueueArgs({...event,recipient_handle:""},cutoff),null);
  assert.equal(toPersonalPushEnqueueArgs({...event,score_id:0},cutoff),null);
});
test("default-off never calls database",async()=>{
  const db={rpc(){throw Error("Should not be called")}};
  assert.equal((await enqueueVerifiedPersonalPushEvents({events:[event],cutoff,db})).mode,"disabled");
});
test("deduplicates batch and recognizes server insert/no-op",async()=>{
  const calls=[];
  const db={rpc:async(name,args)=>{calls.push({name,args});return {data:"inserted",error:null}}};
  const result=await enqueueVerifiedPersonalPushEvents({
    events:[event,event],cutoff,db,enabled:true});
  assert.equal(result.inserted,1);
  assert.equal(result.duplicates,1);
  assert.equal(result.rejected,0);
  assert.equal(calls.length,1);
  assert.equal(calls[0].name,"arcade_personal_push_enqueue_v2");
});
test("fails closed on RPC errors",async()=>{
  const db={rpc:async()=>({data:null,error:{code:"42501"}})};
  await assert.rejects(enqueueVerifiedPersonalPushEvents({events:[event],cutoff,db,enabled:true}));
});

test("matching server replay is safe but rejection is not",async()=>{
  const duplicateDb={rpc:async()=>({data:"duplicate",error:null})};
  const duplicate=await enqueueVerifiedPersonalPushEvents({events:[event],cutoff,db:duplicateDb,enabled:true});
  assert.equal(duplicate.duplicates,1);
  assert.equal(duplicate.rejected,0);
  const rejectedDb={rpc:async()=>({data:"rejected",error:null})};
  const rejected=await enqueueVerifiedPersonalPushEvents({events:[event],cutoff,db:rejectedDb,enabled:true});
  assert.equal(rejected.rejected,1);
});

test("trusted verified award after activation maps to one prospective achievement event",()=>{
  const award={id:"daily_champion:2026-12-02:DON",player:"DON",name:"Daily Champion",
    verified_at:"2026-12-02T15:00:00Z",
    verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const planned=planVerifiedLedgerAchievement(award,cutoff);
  assert.equal(planned.recipient_handle,"DON");
  assert.equal(planned.kind,"achievement");
  assert.equal(planned.event_key,"achievement:"+award.id);
  assert.equal(toPersonalPushEnqueueArgs(planned,cutoff).p_score_id,null);
});
test("ledger planner rejects historical, unverified, self-entered and invalid awards",()=>{
  const award={id:"daily_champion:2026-12-02:DON",player:"DON",name:"Daily Champion",
    verified_at:"2026-12-02T15:00:00Z",verification_method:"approved_iscored_score"};
  assert.equal(planVerifiedLedgerAchievement({...award,verified_at:"2026-11-01T00:00:00Z"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,verification_method:"prospective_server_recorded_social_event_self_entered_initials"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,verification_method:"preview_only"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,id:"unsafe/award"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,name:""},cutoff),null);
});
