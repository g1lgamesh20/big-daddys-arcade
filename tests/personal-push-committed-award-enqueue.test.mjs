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

test("production remains blocked without independent approval even when allowlisted",()=>{
  const r=run({
    PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
    SUPABASE_URL:"https://jrqzwlowxofnyqpmjgkg.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY:"fake",
    PERSONAL_PUSH_ACTIVATED_AT:"2026-12-01T00:00:00Z",
    PERSONAL_PUSH_ALLOWED_PROJECT_REF:"jrqzwlowxofnyqpmjgkg"
  });
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/not explicitly allowed/);
});
test("staging runner with future cutoff has no eligible trophy and makes no requests",()=>{
  const r=run({
    PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
    SUPABASE_URL:"https://ndpqwuqphxezbrvqboyw.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY:"fake",
    PERSONAL_PUSH_ACTIVATED_AT:"2099-01-01T00:00:00Z",
    PERSONAL_PUSH_ALLOWED_PROJECT_REF:"ndpqwuqphxezbrvqboyw"
  });
  assert.equal(r.status,0,r.stderr);
  const data=JSON.parse(r.stdout);
  assert.equal(data.attempted,0);
  assert.equal(data.inserted,0);
  assert.equal(data.providerSends,0);
});

test("production runner refuses missing service credential even with approval",()=>{
  const r=run({
    PERSONAL_PUSH_ACHIEVEMENT_ENQUEUE_ENABLED:"true",
    SUPABASE_URL:"https://jrqzwlowxofnyqpmjgkg.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY:"",
    PERSONAL_PUSH_ACTIVATED_AT:"2026-12-02T00:00:00Z",
    PERSONAL_PUSH_ALLOWED_PROJECT_REF:"jrqzwlowxofnyqpmjgkg",
    PERSONAL_PUSH_PRODUCTION_ENQUEUE_APPROVED:"true"
  });
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Missing server-only/);
});
