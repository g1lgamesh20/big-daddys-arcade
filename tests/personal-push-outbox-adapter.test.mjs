import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {toPersonalPushEnqueueArgs,enqueueVerifiedPersonalPushEvents,planVerifiedLedgerAchievement,planNewVerifiedLedgerAchievements,enqueueNewVerifiedLedgerAchievements,planCommittedVerifiedLedgerAchievements,enqueueCommittedVerifiedLedgerAchievements}=await import(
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
    date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  assert.equal(planVerifiedLedgerAchievement({...award,verified_at:"2026-11-01T00:00:00Z"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,verification_method:"prospective_server_recorded_social_event_self_entered_initials"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,verification_method:"preview_only"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,id:"unsafe/award"},cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,name:""},cutoff),null);
});

test("ledger delta plans only newly verified awards after activation",()=>{
  const old={id:"daily_champion:old:DON",player:"DON",name:"Old",verified_at:"2026-11-20T00:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const fresh={id:"daily_champion:new:DON",player:"DON",name:"New",date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const previousLedger={schema_version:1,awards:[old]};
  const currentLedger={schema_version:1,awards:[old,fresh]};
  assert.deepEqual(planNewVerifiedLedgerAchievements({previousLedger,currentLedger,cutoff}).map(e=>e.event_key),["achievement:"+fresh.id]);
  assert.deepEqual(planNewVerifiedLedgerAchievements({previousLedger:currentLedger,currentLedger,cutoff}),[]);
});
test("ledger delta refuses missing baseline, removed history and duplicate IDs",()=>{
  const award={id:"daily_champion:old:DON",player:"DON",name:"Old",verified_at:"2026-11-20T00:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const base={schema_version:1,awards:[award]};
  assert.throws(()=>planNewVerifiedLedgerAchievements({currentLedger:base,cutoff}));
  assert.throws(()=>planNewVerifiedLedgerAchievements({previousLedger:base,currentLedger:{schema_version:1,awards:[]},cutoff}));
  assert.throws(()=>planNewVerifiedLedgerAchievements({previousLedger:{schema_version:1,awards:[]},currentLedger:{schema_version:1,awards:[award,award]},cutoff}));
});

test("ledger integration is disabled by default and cannot touch database",async()=>{
  const db={rpc(){throw Error("Unexpected DB call")}};
  const result=await enqueueNewVerifiedLedgerAchievements({db});
  assert.equal(result.mode,"disabled");
});
test("trusted new ledger award queues once and recognizes replay",async()=>{
  const old={id:"daily_champion:old:DON",player:"DON",name:"Old",verified_at:"2026-11-20T00:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const fresh={id:"daily_champion:new:DON",player:"DON",name:"New",date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const previousLedger={schema_version:1,awards:[old]};
  const currentLedger={schema_version:1,awards:[old,fresh]};
  const calls=[];
  const db={rpc:async(name,args)=>{calls.push({name,args});return {data:calls.length===1?"inserted":"duplicate",error:null}}};
  const input={previousLedger,currentLedger,cutoff,db,enabled:true};
  const first=await enqueueNewVerifiedLedgerAchievements(input);
  const replay=await enqueueNewVerifiedLedgerAchievements(input);
  assert.equal(first.inserted,1);
  assert.equal(replay.duplicates,1);
  assert.equal(calls.length,2);
  assert.equal(calls[0].args.p_event_key,"achievement:"+fresh.id);
});
test("ledger integration fails closed on rejected recipient or changed payload",async()=>{
  const award={id:"daily_champion:new:DON",player:"DON",name:"New",date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const db={rpc:async()=>({data:"rejected",error:null})};
  await assert.rejects(enqueueNewVerifiedLedgerAchievements({
    previousLedger:{schema_version:1,awards:[]},
    currentLedger:{schema_version:1,awards:[award]},cutoff,db,enabled:true
  }),/checkpoint/);
});

test("JS queue and Python preview both reject historical evidence rewrites",()=>{
  const old={id:"old",player:"DON",name:"Old",verified_at:"2026-11-20T00:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const previousLedger={schema_version:1,awards:[old]};
  const currentLedger={schema_version:1,awards:[{...old,name:"Altered"}]};
  assert.throws(()=>planNewVerifiedLedgerAchievements({previousLedger,currentLedger,cutoff}),/history changed/);
});
test("achievement planner requires timezone-aware timestamps",()=>{
  const award={id:"new",player:"DON",name:"New",verified_at:"2026-12-02T15:00:00",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  assert.equal(planVerifiedLedgerAchievement(award,cutoff),null);
  assert.equal(planVerifiedLedgerAchievement({...award,verified_at:"2026-12-02T15:00:00Z"},"2026-12-01T00:00:00"),null);
});

test("unchanged historical award with reordered JSON keys is accepted",()=>{
  const old={id:"old",player:"DON",name:"Old",verified_at:"2026-11-20T00:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
  const reordered={verification_method:old.verification_method,verified_at:old.verified_at,name:old.name,player:old.player,id:old.id};
  assert.deepEqual(planNewVerifiedLedgerAchievements({
    previousLedger:{schema_version:1,awards:[old]},
    currentLedger:{schema_version:1,awards:[reordered]},cutoff
  }),[]);
});

test("committed ledger scan includes approved awards without previous Git baseline",()=>{
 const award={id:"daily_champion:new:DON",player:"DON",name:"Daily Champion",
   date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
 const ledger={schema_version:1,awards:[award]};
 assert.deepEqual(planCommittedVerifiedLedgerAchievements({ledger,cutoff}).map(x=>x.event_key),
   ["achievement:"+award.id]);
});
test("player-claimed secret and unverified methods never trigger personal push",()=>{
 const base={player:"DON",name:"Easter Egg",date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z"};
 const ledger={schema_version:1,awards:[
   {...base,id:"easter_egg:DON",verification_method:"player_claimed_secret_discovery_no_identity_verification"},
   {...base,id:"unverified:DON",verification_method:"manual_claim"},
   {...base,id:"approved:DON",verification_method:"operator_confirmed_iscored_approved_photo_and_time"}
 ]};
 assert.deepEqual(planCommittedVerifiedLedgerAchievements({ledger,cutoff}).map(x=>x.event_key),
   ["achievement:approved:DON"]);
});
test("committed ledger scan is idempotent across scheduled runs",async()=>{
 const award={id:"daily_champion:new:DON",player:"DON",name:"Daily Champion",
   date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
 const ledger={schema_version:1,awards:[award]};
 let count=0;
 const db={rpc:async()=>({data:++count===1?"inserted":"duplicate",error:null})};
 const args={ledger,cutoff,db,enabled:true};
 assert.equal((await enqueueCommittedVerifiedLedgerAchievements(args)).inserted,1);
 assert.equal((await enqueueCommittedVerifiedLedgerAchievements(args)).duplicates,1);
 assert.equal(count,2);
});
test("committed ledger scan fails closed on duplicate IDs or rejection",async()=>{
 const award={id:"daily_champion:new:DON",player:"DON",name:"Daily Champion",
   date:"2026-12-02",verified_at:"2026-12-02T15:00:00Z",verification_method:"iscored_postfix_submission_time_and_locked_prestart_baseline"};
 assert.throws(()=>planCommittedVerifiedLedgerAchievements({
   ledger:{schema_version:1,awards:[award,award]},cutoff
 }),/duplicate/);
 const db={rpc:async()=>({data:"rejected",error:null})};
 await assert.rejects(enqueueCommittedVerifiedLedgerAchievements({
   ledger:{schema_version:1,awards:[award]},cutoff,db,enabled:true
 }),/retry after review/);
});
