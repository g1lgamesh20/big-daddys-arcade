# Player Pass production release preparation — 2026-11-30

## Isolation
This branch is **not deployed**. Do not merge into main until production backend and security checks pass. Production Supabase project: `jrqzwlowxofnyqpmjgkg`; isolated tested Supabase: `ndpqwuqphxezbrvqboyw`.

## Verified differences
- Test frontend modules are not present in production main.
- Test functions use ten-character code suffixes, SHA-256 code hashes, and `arcade_test_player_pass_*` tables.
- Existing production functions use four-character code suffixes, HMAC-peppered digests, and `arcade_private.player_pass_*` tables.
- Production has existing player-pass admin/device/code records: preserve these.
- Test operator supports list_devices and revoke_device; production operator does not.
- Test DON binding uses server-verified GitHub Auth UUID and active device role; preserve the same security intent in production, not a browser flag.
- Test Turnstile secret and public site key must not be copied blindly to production; provision and verify production configuration.

## Release gates
- [ ] Design additive migration for production `arcade_private` tables and RPCs, preserving existing rows.
- [ ] Add device list/revoke to production operator, with immutable user-ID, GitHub provider, active admin role, and server-side authorization.
- [ ] Reconcile code format/digest across production issuer and redeemer. Never mix test SHA-256 codes with production HMAC digests.
- [ ] Confirm production Turnstile secret, public key, allowed hostname, GitHub OAuth redirect, and anonymous auth.
- [ ] Check RPC execute grants, RLS, rate limiting, one-use redemption, revoked-session checks, and server-side ownership.
- [ ] Port and adapt tested frontend modules to production settings on this branch; no staging URL, TESTPLAYER/TESTADMIN privileged path, or staging-only bypasses.
- [ ] Integrate behind a disabled-by-default feature flag; preserve existing live arcade, OneSignal, iScored, challenges, and Test Lab.
- [ ] Verify code syntax, endpoint responses, and rollback steps before merge.
- [ ] Operator-controlled pilot; then enable for players.

## Rollback
Disable Player Pass feature flag and revert only the production frontend activation commit. Keep existing player-pass records intact; do not drop tables. Edge Function rollback requires redeploy of captured previous versions.

## Status
Preparation branch created; no production deployment or database mutation performed.
