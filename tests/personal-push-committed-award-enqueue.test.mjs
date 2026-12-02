import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
const script=new URL("../tools/personal_push_committed_award_enqueue.mjs",import.meta.url);
const run=extra=>spawnSync(process.execPath,[script.pathname],{
  encoding:"utf8",timeout:10000,
  env:{...process.env,PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"false",
    SUPABASE_URL:"",SUPABASE_SERVICE_ROLE_KEY:"",PERSONAL_PUSH_ACTIVATED_AT:"",...extra}
});
test("trophy queue runner stays OFF and never needs credentials",()=>{
  const r=run();
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/enqueue OFF/);
});
test("enabled runner refuses missing server-only credentials",()=>{
  const r=run({PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true"});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Missing server-only/);
});
test("enabled runner refuses project not on explicit allowlist",()=>{
  const r=run({
    PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
    SUPABASE_URL:"https://jrqzwlowxofnyqpmjgkg.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY:"fake",
    PERSONAL_PUSH_ACTIVATED_AT:"2026-12-01T00:00:00Z",
    PERSONAL_PUSH_ALLOWED_PROJECT_REF:"ndpqwuqphxezbrvqboyw"
  });
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/not explicitly allowed/);
});
