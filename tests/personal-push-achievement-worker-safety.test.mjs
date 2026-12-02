import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts",import.meta.url),"utf8");
const claim=readFileSync(new URL("../supabase/review-only/personal-push-worker-rpc.sql",import.meta.url),"utf8");
test("personal delivery remains disabled unless separately approved",()=>{
  assert.match(worker,/PERSONAL_PUSH_SEND_ENABLED/);
  assert.match(worker,/PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED/);
  assert.match(worker,/Staging-only worker restriction/);
  assert.match(worker,/ndpqwuqphxezbrvqboyw\.supabase\.co/);
  assert.doesNotMatch(worker,/jrqzwlowxofnyqpmjgkg/);
});
test("staging worker only claims verified achievement kind",()=>{
  assert.match(claim,/o\.kind\s*=\s*'achievement'/);
  assert.doesNotMatch(claim,/o\.kind in \('achievement','medal_trash_talk'\)/);
  assert.match(worker,/event\.kind !== "achievement"/);
  assert.match(worker,/include_subscription_ids:targets/);
  assert.doesNotMatch(worker,/included_segments/);
});
