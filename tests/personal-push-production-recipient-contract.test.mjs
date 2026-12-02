// Production recipient isolation contract. Offline, no credentials or network calls.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../supabase/functions/personal-push-worker/index.ts", import.meta.url), "utf8");
const endpoint = readFileSync(new URL("../supabase/functions/player-push-bind/index.ts", import.meta.url), "utf8");
const rpc = readFileSync(new URL("../supabase/review-only/personal-push-bind-rpc.sql", import.meta.url), "utf8");
const startup = readFileSync(new URL("../player-pass-startup.js", import.meta.url), "utf8");

test("production delivery remains disabled while recipient registration is unfinished", () => {
  assert.match(startup, /PERSONAL_PUSH_ENABLED\s*=\s*false/);
  assert.match(worker, /PERSONAL_PUSH_PRODUCTION_SEND_APPROVED/);
  assert.match(worker, /PERSONAL_PUSH_ACHIEVEMENT_DELIVERY_APPROVED/);
  assert.match(worker, /PERSONAL_PUSH_SEND_ENABLED/);
});

test("worker never targets broad OneSignal segments or external aliases", () => {
  assert.match(worker, /include_subscription_ids:\s*targets/);
  assert.doesNotMatch(worker, /included_segments\s*:/);
  assert.doesNotMatch(worker, /include_aliases\s*:/);
  assert.match(worker, /arcade_personal_push_targets/);
  assert.match(worker, /p_player_id:\s*event\.recipient_player_id/);
});

test("binding requires authenticated Player Pass identity and rejects subscription takeover", () => {
  assert.match(rpc, /where d\.auth_user_id=p_auth_user_id and d\.revoked_at is null/);
  assert.match(rpc, /if v_count <> 1/);
  assert.match(rpc, /Subscription already associated/);
  assert.match(rpc, /revoke all on function public\.arcade_personal_push_bind/);
  assert.match(rpc, /to service_role/);
  assert.match(endpoint, /auth\.getUser\(/);
});

const registry = readFileSync(new URL("../supabase/review-only/personal-push-subscription-registry.sql", import.meta.url), "utf8");
const targets = readFileSync(new URL("../supabase/review-only/personal-push-targets-rpc.sql", import.meta.url), "utf8");
const audit = readFileSync(new URL("../supabase/review-only/personal-push-production-isolation-audit.sql", import.meta.url), "utf8");

test("private subscription registry denies direct browser access", () => {
  assert.match(registry, /enable row level security/);
  assert.match(registry, /revoke all on table arcade_private\.player_push_subscriptions from public, anon, authenticated/);
  assert.match(registry, /id uuid primary key/);
  assert.match(registry, /subscription_id text not null unique/);
});

test("recipient lookup excludes revoked devices and revoked subscriptions", () => {
  assert.match(targets, /d\.revoked_at is null/);
  assert.match(targets, /s\.revoked_at is null/);
  assert.match(targets, /p\.id=p_player_id/);
  assert.match(targets, /revoke all on function public\.arcade_personal_push_targets/);
});

test("production audit detects cross-player collisions without exposing identifiers", () => {
  assert.match(audit, /count\(distinct iscored_handle\)>1/);
  assert.match(audit, /cross_player_subscription_conflicts/);
  assert.doesNotMatch(audit, /select\s+\*\s+from\s+arcade_private\.player_push_subscriptions/i);
});


test("revoking a Player Pass device retires its subscriptions on the server", () => {
  assert.match(registry, /create trigger player_push_revoke_device/);
  assert.match(registry, /after update of revoked_at on arcade_private\.player_pass_devices/);
  assert.match(registry, /old\.revoked_at is null and new\.revoked_at is not null/);
  assert.match(registry, /where s\.device_id=new\.id and s\.revoked_at is null/);
  assert.match(registry, /revoke all on function arcade_private\.revoke_player_push_on_device_revocation/);
});
