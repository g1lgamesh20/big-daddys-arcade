import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts",import.meta.url),"utf8");
const claim=readFileSync(new URL("../supabase/review-only/personal-push-worker-rpc.sql",import.meta.url),"utf8");
test("personal delivery remains disabled unless separately approved",()=>{
  assert.match(worker,/PERSONAL_PUSH_SEND_ENABLED/);
  assert.match(worker,/PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED/);
  assert.match(worker,/PERSONAL_PUSH_PRODUCTION_SEND_APPROVED/);
  assert.match(worker,/Project not approved for delivery/);
  assert.match(worker,/ndpqwuqphxezbrvqboyw\.supabase\.co/);
  assert.match(worker,/jrqzwlowxofnyqpmjgkg/);
  assert.match(worker,/PERSONAL_PUSH_ALLOWED_PROJECT_REF/);
});
test("staging worker only claims verified achievement kind",()=>{
  assert.match(claim,/o\.kind\s*=\s*'achievement'/);
  assert.doesNotMatch(claim,/o\.kind in \('achievement','medal_trash_talk'\)/);
  assert.match(worker,/event\.kind !== "achievement"/);
  assert.match(worker,/include_subscription_ids:targets/);
  assert.doesNotMatch(worker,/included_segments/);
});

test("worker event guard is valid source text, not a literal escaped newline",()=>{
  assert.doesNotMatch(worker,/;\\n\s*if\s*\(/);
  assert.match(worker,/if \(!event\) return json\(200,\{ok:true,sent:0\}\);\s*if \(event\.kind !== "achievement"\)/);
  assert.match(worker,/if \(!staging && !production\)/);
});
