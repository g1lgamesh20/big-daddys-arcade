# THURSDAY LIVE DUEL PILOT — OPERATOR RUNBOOK
**Status: PREPARATION, NOT ENABLED. No live Duel backend has been deployed.**
**Date:** Thursday, December 3, 2026 (America/New_York)
**Goal:** Small, opt-in, in-room testing on personal devices without disturbing the arcade PWA.

## Critical blockers before real send
1. Production-aware player-level `arcade_duel_create` must be implemented and tested. Existing staging issuance uses `arcade_test_player_pass_devices` and auth-user IDs; it is NOT safe for production.
2. Complete iScored roster and eligible game catalog must be populated via trusted sync. Roster generator currently only emits review-only SQL.
3. Approved Duel database schema, inbox and response RPCs must be deployed with explicit operator consent, RLS/grants reviewed, and tested with active/revoked Player Pass.
4. A private OneSignal dispatcher must target opted-in personal subscriptions ONLY, never the shared arcade tablet. Test one explicitly opted-in recipient before wider send.
5. Duel UI must be integrated with the existing production Player Pass client without overwriting the newer production index.html; branch's old index.html MUST NOT be merged wholesale.
6. Duel invitations are created and delivered ONLY when a player actively challenges someone. They may accept and play immediately, even when a Thursday-issued Duel targets the FOLLOWING Thursday. No pilot scheduling exception is needed. A Thursday Dec 3 invitation has through Thursday Dec 10 to play, with the previously specified response and score cutoffs. This is entirely separate from the recurring Thursday Arcade Challenge.

## Suggested first live test (after blockers and operator approval)
- Operator + two consenting friends, each on their own phone, all using active Player Pass.
- Confirm full rival roster: active players highlighted, unregistered locked, self locked.
- Confirm anonymous/revoked accounts cannot issue or accept.
- Send ONE invitation to a consenting player, verify ONLY their personal phone receives the private notification.
- Accept on recipient phone; confirm challenger cannot accept on recipient's behalf.
- Send ONE second invitation and decline; check chicken-cluck audio occurs only after deliberate interaction.
- Test Remind Me Later and re-open; check no repeat notification spam.
- Verify duplicate submit idempotency, refresh/reload, and two devices for same player.
- Verify shared arcade tablet receives NO private challenge push.
- Use a fictional/test-labelled Duel or operator-controlled test record before treating scores/achievements as real.
- Do not award Chicken/Ghost/Gladiator, settle scores, or announce winners during pilot without explicit agreed rules.
- Record device/OS, test time in Eastern, observed result, and failures; never log pass codes, auth tokens or subscription IDs.

## Rollback
- First disable issuance via server config; block dispatcher; then hide pilot entry point if needed.
- Do not revoke unrelated Player Passes or disable existing OneSignal/medal notifications.
- Preserve audit trail and notify pilot participants that test invites are not competitive records.

## Operator decision needed
- Approve deployment to an isolated pilot environment and private test pushes to named, consenting personal devices.
- No schedule exception: Thursday Dec 3 Duel invitations target Thursday Dec 10, but play can begin immediately upon invitation. Confirm operator approval before any real deployment or private push.
