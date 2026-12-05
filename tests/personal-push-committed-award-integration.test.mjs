import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {enqueueCommittedVerifiedLedgerAchievements,planVerifiedDuelAchievements,planCommittedVerifiedLedgerAchievements}=await import(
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

test("expanded verified methods are prospective, not historical",()=>{
 const methods=["iscored_postfix_submission_time_operator_9am_approval_cutoff","permanent_verified_daily_champion_award_history","approved_iscored_new_id_improved_existing_gold","approved_iscored_original_submission_timestamp","postfix_approved_iscored_original_submission_time_and_whitelisted_game_id","approved_near_miss_within_1pct_after_observed_gold_baseline","postcutover_approved_reclaim_after_observed_gold_loss","two_distinct_postcutover_approved_gold_takeovers_same_eastern_day","approved_score_final_five_minutes_et_above_prestart_locked_daily_champion","postcutover_approved_scores_and_observed_gold_takeover"];
 const fresh=methods.map((m,i)=>({...trophy("new"+i,"2026-12-06T15:00:00Z",m),date:"2026-12-06"}));
 const old=methods.map((m,i)=>({...trophy("old"+i,"2026-12-05T16:00:00Z",m),date:"2026-12-05"}));
 assert.equal(planCommittedVerifiedLedgerAchievements({ledger:{schema_version:1,awards:[...fresh,...old]},cutoff}).length,methods.length);
});
test("December monthly awards notify after January finalization",()=>{
 const a={...trophy("gotm_podium_1:2026-12-01:TESTPLAYER","2027-01-02T14:12:00Z","iscored_postfix_original_submission_9am_operator_approval"),type:"gotm_podium_1",date:"2026-12-01",event_month:"2026-12"};
 const m={...trophy("monthly_streak:TESTPLAYER:3","2027-01-02T14:12:00Z","permanent_verified_event_history"),type:"monthly_streak",date:"2026-12-01"};
 const legacy={...a,id:"gotm_champion:2026-12-01:TESTPLAYER",type:"gotm_champion"};
 assert.equal(planCommittedVerifiedLedgerAchievements({ledger:{schema_version:1,awards:[a,m,legacy]},cutoff}).length,2);
});
test("all fifteen Duel trophy types target only their verified recipient, never historical awards",()=>{
 const kinds=["duel_issue","duel_answer","duel_first_blood","duel_roll","duel_undefeated","duel_revenge","duel_wrong_guy","duel_seasoned","duel_chicken_no_more","duel_ghost_return","duel_five_wins","duel_25_wins","duel_50_wins","duel_25_plays","duel_50_plays"];
 const rows=kinds.map(type=>({id:type+":FO",type,player:"FO",date:"2026-12-06",verified_at:"2026-12-06T15:00:00Z"}));
 const events=planVerifiedDuelAchievements([...rows,{...rows[0],player:"RDG"},{...rows[1],verified_at:"2026-12-04T15:00:00Z"}],cutoff);
 assert.equal(events.length,15);assert.ok(events.every(e=>e.recipient_handle==="FO"&&e.event_key.startsWith("achievement:duel_")));
});
