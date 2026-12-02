# Staging Player Push Browser Test — operator checklist

**Staging project only:** `ndpqwuqphxezbrvqboyw`. **Production remains OFF.**

## Required staging Edge Function configuration

The deployed `player-push-bind` function fails closed until these two settings exist:

- `PERSONAL_PUSH_ALLOWED_PROJECT_REF=ndpqwuqphxezbrvqboyw`
- `PERSONAL_PUSH_STAGING_ORIGIN=https://<exact HTTPS test browser origin>`

Use the actual HTTPS origin (scheme + host, optional port; no path/trailing slash), **not** the production arcade origin unless explicitly approved for staging testing. Configure these only in the **staging** Supabase project. The function additionally checks that `SUPABASE_URL` equals `https://ndpqwuqphxezbrvqboyw.supabase.co` and requires valid JWT authentication. Supabase-provided `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` must be present. Never place service-role keys in browser code or GitHub Pages.

The connector currently available to the development assistant can deploy Edge Functions but cannot edit project secrets. Set the two values in the Supabase staging dashboard under Edge Function secrets before attempting the browser test.

## Test sequence (no push sends)

1. Keep `PERSONAL_PUSH_ENABLED=false` on production; do not enable or deploy the worker.
2. On a dedicated HTTPS test origin, initialize a staging Supabase client and OneSignal subscription; do not reuse a production OneSignal subscription ID or credentials.
3. Sign in as a staging Player Pass test user with an active device. Capture only success/failure, never the JWT or subscription ID in logs.
4. Invoke `player-push-bind` with action `bind` and the test subscription using the staging JWT. Expect HTTP 200. Verify `arcade_personal_push_targets(test_player_id)` returns one target via service role.
5. With a second staging test user, attempt to bind the **same** subscription. Expect HTTP 409; second player's targets must remain zero.
6. Unbind using the first user's valid JWT; verify target count returns to zero. Rebind and revoke the device; verify target count remains zero and the subscription is marked revoked.
7. Verify invalid origin, missing JWT, and missing active Player Pass fail closed. Clear test users and test subscriptions afterward.

**Stop conditions:** any cross-player target, public RPC access, unauthorized 200 response, or unexpected OneSignal delivery. Do not proceed to production until an operator reviews the results.
