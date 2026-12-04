# Existing Duel result Edge Function — integration checkpoint

**Status:** GitHub feature branch only. Not deployed.

The exact ACTIVE production `duel-operator-results` v1 source was copied from Supabase into `supabase/functions/duel-operator-results/index.ts` as a baseline. The branch then added a release-time guard: refuse finalization until nine hours after the stored Friday-midnight-Eastern score deadline. This preserves the current operator authentication, RPC, OneSignal idempotency key, and existing event table.

**Important blockers before deployment:**

1. This TypeScript handler still accepts operator-supplied scores. The offline Python iScored evidence gate is **not** wired into this handler. Therefore this is not yet an automatic verified-score finalizer. Do not deploy as the completed Phase 2 implementation.
2. Roast Roulette is implemented and tested in offline Python, but the live Edge Function still sends the original `result_detail`. Do not claim that Roast Roulette is live.
3. The handler is invoked by an authenticated operator, not by a scheduled Friday 9 AM job. The release-time guard prevents early announcements; it does not schedule them.
4. Ghost and no-show outcomes are not supported by the current two-integer-score SQL finalizer; never substitute zero for missing submissions.
5. The Friday 9 AM calculation assumes the database contract that `score_deadline` is exactly Friday midnight Eastern. Validate this contract server-side and cover DST/year boundaries before deployment.
6. No-send rehearsal should exercise the proposed TypeScript handler with mocked Supabase/iScored/OneSignal dependencies before operator approval and any production changes.

**Verified:** Existing offline Duel CI succeeded at commit `ce9316bd`. This does not validate the new TypeScript server guard.

**Deployment safety:** Production Supabase project `jrqzwlowxofnyqpmjgkg` has not been changed. Existing live Duel records and OneSignal delivery are untouched.
