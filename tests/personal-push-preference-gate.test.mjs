import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const worker=readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts",import.meta.url),"utf8");
const sql=readFileSync(new URL("../supabase/review-only/personal-push-preferences.sql",import.meta.url),"utf8");
test("social notification preference requires explicit initialized row",()=>{
  assert.match(sql,/absence of a row means UNKNOWN, not ON/);
  assert.match(sql,/when p_kind='medal_props' then p\.props_enabled/);
  assert.match(sql,/when p_kind='medal_trash_talk' then p\.trash_talk_enabled/);
  assert.doesNotMatch(sql,/trash_talk_enabled boolean not null default true/);
});
test("draft worker fails closed for unknown, disabled or errored social preferences",()=>{
  assert.match(worker,/arcade_personal_push_preference/);
  assert.match(worker,/if \(preferenceError\)/);
  assert.match(worker,/if \(allowed !== true\)/);
  assert.match(worker,/finish\("suppressed",null,"Personal push preference disabled or unknown"\)/);
});
test("worker safety barrier remains ahead of preference and provider calls",()=>{
  const barrier=worker.indexOf('return json(503,{error:"Personal push verification not yet integrated"})');
  const preference=worker.indexOf('arcade_personal_push_preference');
  const provider=worker.indexOf('https://api.onesignal.com/notifications');
  assert.ok(barrier>0 && preference>barrier && provider>preference);
});
