import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const bindSql=readFileSync(new URL("../supabase/review-only/personal-push-bind-rpc.sql",import.meta.url),"utf8");
const targetSql=readFileSync(new URL("../supabase/review-only/personal-push-targets-rpc.sql",import.meta.url),"utf8");
const edge=readFileSync(new URL("../supabase/functions/player-push-bind/index.ts",import.meta.url),"utf8");

test("binding requires exactly one active authenticated Player Pass device",()=>{
  assert.match(bindSql,/where d\.auth_user_id=p_auth_user_id and d\.revoked_at is null/);
  assert.match(bindSql,/if v_count <> 1 then raise exception 'Active Player Pass required'/);
  assert.match(edge,/auth\.auth\.getUser\(token\)/);
  assert.match(edge,/p_auth_user_id: identity\.user\.id/);
});
test("binding serializes device replacements and first-time subscription claims",()=>{
  assert.match(bindSql,/pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('push-device:'/);
  assert.match(bindSql,/pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('push-sub:'/);
  assert.match(bindSql,/Subscription already associated/);
  assert.match(bindSql,/on conflict \(subscription_id\) do update/);
});
test("revoked subscriptions and revoked devices cannot be delivery targets",()=>{
  assert.match(targetSql,/d\.revoked_at is null/);
  assert.match(targetSql,/s\.revoked_at is null/);
  assert.match(bindSql,/set revoked_at=now\(\),updated_at=now\(\)/);
});
test("browser cannot directly execute privileged binding or targets RPC",()=>{
  for(const sql of [bindSql,targetSql]){
    assert.match(sql,/revoke all on function public\.arcade_personal_push_/);
    assert.match(sql,/from public,anon,authenticated/);
    assert.match(sql,/to service_role/);
  }
});
