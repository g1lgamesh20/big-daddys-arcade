import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("../supabase/functions/personal-push-worker/index.ts",import.meta.url),"utf8");
const rpc=await readFile(new URL("../supabase/review-only/personal-push-worker-rpc.sql",import.meta.url),"utf8");
const owner=await readFile(new URL("../supabase/review-only/personal-push-medal-owner-rpc.sql",import.meta.url),"utf8");
test("draft worker fails closed before queue claims and provider sends",()=>{
 const gate=worker.indexOf('return json(503,{error:"Personal push verification not yet integrated"})');
 const claim=worker.indexOf('db.rpc("arcade_personal_push_claim"');
 const send=worker.indexOf('fetch("https://api.onesignal.com/notifications"');
 assert.ok(gate>0&&claim>gate&&send>claim);
 assert.match(worker,/PERSONAL_PUSH_SEND_ENABLED"\) !== "true"/);
});
test("claim includes score and reserved status, rejects null cutoff",()=>{
 assert.match(rpc,/event_key text, score_id bigint, status text/);
 assert.match(rpc,/c\.event_key,c\.score_id,c\.status/);
 assert.match(rpc,/if p_cutoff is null then/);
 assert.match(rpc,/o\.status='pending'/);
 assert.match(rpc,/o\.occurred_at>=p_cutoff/);
});
test("medal owner RPC is service-role only and private-table scoped",()=>{
 assert.match(owner,/security definer set search_path = ''/);
 assert.match(owner,/arcade_private\.player_pass_players/);
 assert.match(owner,/limit 2/);
 assert.match(owner,/from public,anon,authenticated/);
 assert.match(owner,/to service_role/);
});
