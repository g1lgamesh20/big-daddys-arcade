import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const bind = readFileSync(new URL("../supabase/functions/player-push-bind/index.ts", import.meta.url), "utf8");
const registry = readFileSync(new URL("../supabase/review-only/personal-push-bind-rpc.sql", import.meta.url), "utf8");
const startup = readFileSync(new URL("../player-pass-startup.js", import.meta.url), "utf8");

test("browser binding is staging-only and remains unactivated in production", () => {
  assert.match(bind, /const STAGING_URL = "https:\/\/ndpqwuqphxezbrvqboyw\.supabase\.co"/);
  assert.match(bind, /url !== STAGING_URL/);
  assert.match(bind, /PERSONAL_PUSH_ALLOWED_PROJECT_REF/);
  assert.match(bind, /PERSONAL_PUSH_STAGING_ORIGIN/);
  assert.match(bind, /req\.headers\.get\("origin"\) !== origin/);
  assert.match(startup, /const PERSONAL_PUSH_ENABLED = false/);
  assert.doesNotMatch(bind, /jrqzwlowxofnyqpmjgkg/);
});
test("authenticated identity is server-verified and cannot be selected by caller", () => {
  assert.match(bind, /auth\.auth\.getUser\(token\)/);
  assert.match(bind, /identity\.user\.is_anonymous/);
  assert.match(bind, /p_auth_user_id: identity\.user\.id/);
  assert.doesNotMatch(bind, /p_auth_user_id:\s*body/);
  assert.match(bind, /p_subscription_id: sub/);
  assert.match(bind, /p_action: body\.action/);
});
test("binding requires an active device and disallows cross-player subscription claims", () => {
  assert.match(registry, /v_count <> 1/);
  assert.match(registry, /Subscription already associated/);
  assert.match(registry, /pg_advisory_xact_lock/);
  assert.match(registry, /revoke all on function public\.arcade_personal_push_bind/);
  assert.match(registry, /to service_role/);
});
