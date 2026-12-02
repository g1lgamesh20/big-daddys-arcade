import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";

const runner=new URL("../tools/personal_push_committed_award_enqueue.mjs",import.meta.url);
const ledger=JSON.parse(readFileSync(new URL("../verified-challenge-awards.json",import.meta.url),"utf8"));
const verified=new Set([
  "operator_confirmed_iscored_approved_photo_and_time",
  "iscored_postfix_submission_time_and_locked_prestart_baseline",
  "permanent_verified_event_history",
  "postcutover_approved_iscored_personal_best_evidence",
  "postfix_approved_iscored_original_submission_time",
  "operator_verified_daily_play_ledger",
  "gold_observed_24h_apart_no_recorded_loss"
]);
const expected=ledger.awards.filter(a=>verified.has(a.verification_method)).length;
function execute(mockResult){
  // Node preload replaces fetch before the REAL runner starts. It cannot make
  // network requests: every call is intercepted and validated.
  const preload=`globalThis.fetch=async (url,options)=>{
    if(url!=="https://ndpqwuqphxezbrvqboyw.supabase.co/rest/v1/rpc/arcade_personal_push_enqueue_v2"||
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
  return spawnSync(process.execPath,["--import",importUrl,runner.pathname],{
    encoding:"utf8",timeout:10000,env:{
      ...process.env,
      PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
      SUPABASE_URL:"https://ndpqwuqphxezbrvqboyw.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY:"SYNTHETIC_NOT_A_SECRET",
      PERSONAL_PUSH_ACTIVATED_AT:"2020-01-01T00:00:00Z",
      PERSONAL_PUSH_ALLOWED_PROJECT_REF:"ndpqwuqphxezbrvqboyw"
    }
  });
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
  const r=execute("rejected");
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/retry after review/);
});
