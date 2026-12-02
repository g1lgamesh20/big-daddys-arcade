import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {enqueueCommittedVerifiedLedgerAchievements}=await import(
  "data:text/javascript,"+encodeURIComponent(source)
);
const cutoff="2026-12-02T00:00:00Z";
const trophy=(id,verified_at="2026-12-02T12:00:00Z",method="operator_confirmed_iscored_approved_photo_and_time")=>({
  id,player:"TESTPLAYER",name:"Daily Champion",verified_at,verification_method:method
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
