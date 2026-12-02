import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {enqueueCommittedVerifiedLedgerAchievements}=await import(
  "data:text/javascript,"+encodeURIComponent(source)
);
const cutoff="2026-12-02T00:00:00Z";
const trophy=(id,verified_at="2026-12-02T12:00:00Z",method="operator_confirmed_iscored_approved_photo_and_time")=>({
  id,player:"TESTPLAYER",name:"Daily Champion",date:"2026-12-02",verified_at,verification_method:method
});
function syntheticOutbox(){
  const rows=new Map(),calls=[];
  return {rows,calls,db:{async rpc(name,args){
    assert.equal(name,"arcade_personal_push_enqueue_v2");
    calls.push(args);
    assert.equal(args.p_recipient_handle,"TESTPLAYER");
    assert.equal(args.p_kind,"achievement");
    assert.equal(args.p_activation_cutoff,cutoff);
    assert.equal(args.p_score_id,null);
    const key=args.p_event_key+":"+args.p_recipient_handle;
    if(rows.has(key))return {data:"duplicate",error:null};
    rows.set(key,args);
    return {data:"inserted",error:null};
  }}};
}
test("trusted trophy is queued once; rerunning committed ledger is idempotent",async()=>{
  const q=syntheticOutbox();
  const ledger={schema_version:1,awards:[trophy("qa_daily_champion_1")]};
  const first=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,db:q.db,enabled:true});
  assert.equal(first.inserted,1);
  assert.equal(first.rejected,0);
  assert.equal(q.rows.size,1);
  const again=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,db:q.db,enabled:true});
  assert.equal(again.inserted,0);
  assert.equal(again.duplicates,1);
  assert.equal(q.rows.size,1);
});
test("historical and self-claimed trophies never reach outbox",async()=>{
  const q=syntheticOutbox();
  const ledger={schema_version:1,awards:[
    trophy("qa_old","2026-11-30T12:00:00Z"),
    trophy("qa_claimed","2026-12-02T12:00:00Z","player_claimed_secret_discovery_no_identity_verification")
  ]};
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,db:q.db,enabled:true});
  assert.equal(result.attempted,0);
  assert.equal(q.calls.length,0);
});
test("database rejection is surfaced, not silently acknowledged",async()=>{
  const ledger={schema_version:1,awards:[trophy("qa_rejected")]};
  await assert.rejects(
    enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,enabled:true,db:{
      async rpc(){return {data:"rejected",error:null};}
    }}),
    /rejected/
  );
});
test("disabled queue runner performs no database calls",async()=>{
  const ledger={schema_version:1,awards:[trophy("qa_disabled")]};
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,enabled:false,db:{
    async rpc(){throw Error("should not be called");}
  }});
  assert.equal(result.mode,"disabled");
});

test("all seven observed verified evidence methods are eligible",async()=>{
  const methods=[
    "operator_confirmed_iscored_approved_photo_and_time",
    "iscored_postfix_submission_time_and_locked_prestart_baseline",
    "permanent_verified_event_history",
    "postcutover_approved_iscored_personal_best_evidence",
    "postfix_approved_iscored_original_submission_time",
    "operator_verified_daily_play_ledger",
    "gold_observed_24h_apart_no_recorded_loss"
  ];
  const q=syntheticOutbox();
  const ledger={schema_version:1,awards:methods.map((method,i)=>trophy("qa_method_"+i,undefined,method))};
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,db:q.db,enabled:true});
  assert.equal(result.inserted,7);
  assert.equal(q.rows.size,7);
});
test("substring lookalikes and prospective awards are never considered verified",async()=>{
  const methods=[
    "unverified_approved_iscored",
    "operator_confirmed_iscored_fake",
    "prospective_server_recorded_social_event_self_entered_initials",
    "player_claimed_secret_discovery_no_identity_verification"
  ];
  const q=syntheticOutbox();
  const ledger={schema_version:1,awards:methods.map((method,i)=>trophy("qa_untrusted_"+i,undefined,method))};
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger,cutoff,db:q.db,enabled:true});
  assert.equal(result.attempted,0);
  assert.equal(q.calls.length,0);
});

test("prelaunch earned trophy approved after launch is not sent",async()=>{
  const q=syntheticOutbox();
  const award={...trophy("qa_prelaunch_late_approval"),date:"2026-12-01"};
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger:{schema_version:1,awards:[award]},cutoff,db:q.db,enabled:true});
  assert.equal(result.attempted,0);
  assert.equal(q.calls.length,0);
});
test("first-Gold Treasure Hunter is a trusted achievement after launch",async()=>{
  const q=syntheticOutbox();
  const award=trophy("secret_treasure_hunter:TESTPLAYER",undefined,"approved_first_gold_after_prospective_empty_game_observation");
  const result=await enqueueCommittedVerifiedLedgerAchievements({ledger:{schema_version:1,awards:[award]},cutoff,db:q.db,enabled:true});
  assert.equal(result.inserted,1);
});
