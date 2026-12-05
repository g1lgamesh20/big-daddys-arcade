import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const runner=new URL("../tools/personal_push_committed_award_enqueue.mjs",import.meta.url);
const ledger=JSON.parse(readFileSync(new URL("../verified-challenge-awards.json",import.meta.url),"utf8"));
const verified=new Set([
  "operator_confirmed_iscored_approved_photo_and_time",
  "iscored_postfix_submission_time_and_locked_prestart_baseline",
  "permanent_verified_event_history",
  "postcutover_approved_iscored_personal_best_evidence",
  "postfix_approved_iscored_original_submission_time",
  "operator_verified_daily_play_ledger",
  "gold_observed_24h_apart_no_recorded_loss",
  "approved_first_gold_after_prospective_empty_game_observation"
]);
// Expected real-ledger traffic uses the same prospective policy as the separately
// tested pure planner; transport tests independently validate each RPC payload.
const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {planCommittedVerifiedLedgerAchievements}=await import("data:text/javascript,"+encodeURIComponent(source));
const expected=planCommittedVerifiedLedgerAchievements({ledger,cutoff:"2020-01-01T00:00:00Z"}).length;
function execute(mockResult,{production=false,approved=false,syntheticAward=false}={}){
  // Node preload replaces fetch before the REAL runner starts. It cannot make
  // network requests: every call is intercepted and validated.
  const project=production?"jrqzwlowxofnyqpmjgkg":"ndpqwuqphxezbrvqboyw";
  const preload=`globalThis.fetch=async (url,options)=>{
    if(url==="https://${project}.supabase.co/rest/v1/rpc/arcade_duel_achievement_push_source"){
      if(!${production}||JSON.parse(options.body).p_cutoff!=="2020-01-01T00:00:00Z")throw Error("Unexpected Duel source");
      return {ok:true,json:async()=>[]};
    }
    if(url!=="https://${project}.supabase.co/rest/v1/rpc/arcade_personal_push_enqueue_v2"||
       options.method!=="POST"||
       options.headers.apikey!=="SYNTHETIC_NOT_A_SECRET")
      throw Error("Unexpected outbound request");
    const a=JSON.parse(options.body);
    if(a.p_kind!=="achievement"||!a.p_event_key.startsWith("achievement:")||
       a.p_activation_cutoff!=="2020-01-01T00:00:00Z"||
       a.p_score_id!==null)throw Error("Invalid enqueue payload");
    return {ok:true,json:async()=>${JSON.stringify(mockResult)}};
  };`;
  const importUrl="data:text/javascript,"+encodeURIComponent(preload);
  // Real ledger may contain no eligible postlaunch awards. Inject one isolated,
  // synthetic fixture so rejection-path tests actually exercise the RPC.
  const temp=syntheticAward?mkdtempSync(join(tmpdir(),"arcade-push-test-")):null;
  let runnerPath=runner.pathname;
  if(temp){
    mkdirSync(join(temp,"tools"));
    copyFileSync(runner,join(temp,"tools","personal_push_committed_award_enqueue.mjs"));
    copyFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),join(temp,"personal-push-outbox-adapter.js"));
    writeFileSync(join(temp,"verified-challenge-awards.json"),JSON.stringify({schema_version:1,awards:[{
      id:"qa_transport_rejection",player:"TESTPLAYER",name:"Daily Champion",date:"2026-12-02",
      verified_at:"2026-12-02T12:00:00Z",verification_method:"operator_confirmed_iscored_approved_photo_and_time"
    }]}));
    runnerPath=join(temp,"tools","personal_push_committed_award_enqueue.mjs");
  }
  try{return spawnSync(process.execPath,["--import",importUrl,runnerPath],{
    encoding:"utf8",timeout:10000,env:{
      ...process.env,
      PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
      SUPABASE_URL:`https://${project}.supabase.co`,
      SUPABASE_SERVICE_ROLE_KEY:"SYNTHETIC_NOT_A_SECRET",
      PERSONAL_PUSH_ACTIVATED_AT:"2020-01-01T00:00:00Z",
      PERSONAL_PUSH_ALLOWED_PROJECT_REF:project,
      PERSONAL_PUSH_PRODUCTION_ENQUEUE_APPROVED:approved?"true":"false"
    }
  });}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
}
test("real staging-locked runner sends correct RPC payloads through intercepted transport",()=>{
  const r=execute("inserted");
  assert.equal(r.status,0,r.stderr);
  const out=JSON.parse(r.stdout);
  assert.equal(out.attempted,expected);
  assert.equal(out.inserted,expected);
  assert.equal(out.rejected,0);
  assert.equal(out.providerSends,0);
});
test("real runner fails closed if staging RPC rejects an award",()=>{
  const r=execute("rejected",{syntheticAward:true});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/retry after review/);
});

test("production transport stays blocked without independent approval flag",()=>{
  const r=execute("inserted",{production:true,approved:false});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/not explicitly allowed/);
});
test("explicitly approved production runner enqueues verified events but never sends",()=>{
  const r=execute("inserted",{production:true,approved:true});
  assert.equal(r.status,0,r.stderr);
  const out=JSON.parse(r.stdout);
  assert.equal(out.mode,"production-enqueue-only");
  assert.equal(out.attempted,expected);
  assert.equal(out.inserted,expected);
  assert.equal(out.providerSends,0);
});
