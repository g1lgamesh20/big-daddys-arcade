// Production recipient isolation contract. Offline, no credentials or network calls.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts", import.meta.url), "utf8");
const binder = readFileSync(new URL("../supabase/functions/player-push-bind/index.ts", import.meta.url), "utf8");
const rpc = readFileSync(new URL("../supabase/review-only/personal-push-bind-rpc.sql", import.meta.url), "utf8");
const startup = readFileSync(new URL("../player-pass-startup.js", import.meta.url), "utf8");

test("production delivery remains disabled while recipient registration is unfinished", () => {
  assert.match(startup, /PERSONAL_PUSH_ENABLED\\s*=\\s*false/);
  assert.match(worker, /return json\\(503,\\{error:"Personal push verification not yet integrated"\\}\\)/);
});

test("worker never targets broad OneSignal segments or external aliases", () => {
  assert.match(worker, /include_subscription_ids:\\s*targets/);
  assert.doesNotMatch(worker, /included_segments\\s*:/);
  assert.doesNotMatch(worker, /include_aliases\\s*:/);
  assert.match(worker, /arcade_personal_push_targets/);
  assert.match(worker, /p_player_id:\\s*event\\.recipient_player_id/);
});

test("binding requires authenticated Player Pass identity and rejects subscription takeover", () => {
  assert.match(rpc, /where d\\.auth_user_id=p_auth_user_id and d\\.revoked_at is null/);
  assert.match(rpc, /if v_count <> 1/);
  assert.match(rpc, /Subscription already associated/);
  assert.match(rpc, /revoke all on function public\\.arcade_personal_push_bind/);
  assert.match(rpc, /to service_role/);
  assert.match(binder, /auth\\.getUser\\(/);
});
