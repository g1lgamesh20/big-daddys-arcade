import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts",import.meta.url),"utf8");
const audit=readFileSync(new URL("../supabase/review-only/personal-push-delivery-reconciliation.sql",import.meta.url),"utf8");
test("worker is still blocked before provider delivery",()=>{
  assert.match(worker,/return json\(503,\{error:"Personal push verification not yet integrated"\}\)/);
  assert.match(worker,/PERSONAL_PUSH_SEND_ENABLED/);
});
test("provider acceptance is not reported successful if checkpoint fails",()=>{
  assert.match(worker,/if \(!\(await finish\("sent",result\.id\)\)\)/);
  assert.match(worker,/Provider accepted; delivery record needs reconciliation/);
});
test("uncertain outcomes never trigger automatic requeue",()=>{
  assert.match(audit,/never blind-retry/i);
  assert.match(audit,/status='reserved'/);
  assert.match(audit,/status='failed'/);
  assert.doesNotMatch(audit,/\bupdate\s+arcade_private\.personal_push_outbox\b/i);
});
