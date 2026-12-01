# December 1 housekeeping — release verification

**Status:** Draft PR #108 only. Do not merge frontend until the authenticated `arcade-easter-egg` Edge Function is ready to deploy in the same release window. The currently deployed POST endpoint accepts caller-supplied initials; the staged frontend intentionally uses a new authenticated POST contract.

## Verified database compatibility (December 1)
- The production `arcade_my_player_pass_role` RPC is executable by `authenticated`, not `anon`; active Player Pass sessions use the authenticated database role even when their Supabase Auth user is anonymous.
- The Easter Egg claims table has a CHECK constraint restricting handles to 1–3 uppercase letters, digits, or spaces.
- All 15 registered Player Pass handles currently fit that constraint. Frontend and review-only backend validation now match it.
- This is a database/static compatibility review, **not** a successful end-to-end authenticated POST test.

## Automated test evidence
- GitHub Actions Easter Egg offline contract tests run #2 completed successfully: https://github.com/g1lgamesh20/big-daddys-arcade/actions/runs/46707022318
- All 10 mocked contract scenarios passed. These do not exercise a real signed-in session or production database writes.
- The `index.html` script version was updated to load the new Easter Egg identity UI rather than reusing the previously cached script.

## Pre-release
- [ ] Review `supabase/review-only/arcade-easter-egg-player-pass/index.ts` and deploy it to a test environment or safely validate the full request flow.
- [ ] Verify GET still returns existing Easter Egg claims.
- [ ] POST without Authorization: rejected; POST with invalid or expired token: rejected.
- [ ] POST with an authenticated Supabase user lacking an active Player Pass: rejected.
- [ ] POST with an active regular Player Pass (anonymous Supabase Auth user): awarded only to its mapped handle.
- [ ] POST with DON's verified GitHub Player Pass: awarded only to DON.
- [ ] POST body with a different `initials` field cannot alter the awarded player.
- [ ] Duplicate claim returns `new_award:false`; no duplicate trophy.

## Browser / mobile
- [ ] Guest discovers the five-second Space Invader Easter Egg: no initials field; instructed to activate Player Pass.
- [ ] Regular verified Player Pass discovers Easter Egg: sees own handle; claims successfully.
- [ ] DON discovers Easter Egg: sees DON; claims successfully.
- [ ] Rules modal displays new difficulty, no-exploit, midnight Eastern rules before photo rule.
- [ ] Rules acceptance checkbox required; closing/canceling does not enter iScored.
- [ ] DON-only Developer Control Room reset button reopens rules modal.
- [ ] Regular players cannot reveal locked secrets by holding.
- [ ] Verified DON can reveal locked secret after 3 seconds, not 7.
- [ ] Logging out or switching identity clears operator reveal privileges.
- [ ] Never Give Up! remains Legendary and its exact award requirements are unchanged.
- [ ] Existing OneSignal guest broadcast, trophies, Test Lab and iScored flows continue to work.

## Release order
1. Complete review and test both client and Edge Function.
2. Coordinate production backend deployment and PR merge so neither incompatible half is left live.
3. Verify Easter Egg GET and authenticated POST after release.
4. Verify mobile Player Pass, secret reveal and rules acceptance.
5. Keep personalized push PR #107 on hold.
