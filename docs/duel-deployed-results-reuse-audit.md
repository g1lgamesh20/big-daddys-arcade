# Deployed Duel result path audit — 2026-12-04

**Read-only inspection of live Supabase** `jrqzwlowxofnyqpmjgkg`; no production SQL writes, Edge Function deploys, or OneSignal calls.

## Confirmed deployed functions

- `duel-private-invite-push` ACTIVE v1: verified authenticated request, `arcade_duel_claim_push`, target subscription lookup, OneSignal call with deterministic UUID derived from event key.
- `duel-public-announcement-push` ACTIVE v1: authenticated request, `arcade_duel_claim_public_push`, supports **issued/accepted/declined only**, broadcasts to subscribed users, stable OneSignal UUID idempotency key.
- `duel-operator-results` ACTIVE v1: GitHub-provider operator authentication plus active-admin check, preview of accepted Duel after score deadline, manually supplied nonnegative integer scores with `confirm_verified=true`, `arcade_duel_finalize_verified`, reads `arcade_duel_public_events` completed event and broadcasts its `result_detail` with deterministic OneSignal idempotency UUID.

## Confirmed live database

- `arcade_duels` includes Player Pass IDs, game ID/name, Thursday target, response and score deadlines, status, timestamps.
- `arcade_duel_public_events` includes event key, type, winner, result detail, score columns, claimed/delivered/provider fields.
- `arcade_duel_notification_outbox` exists.
- RPCs `arcade_duel_finalize_verified`, `arcade_duel_claim_public_push`, `arcade_duel_claim_push` exist.

## Crucial reuse conclusion

**Do not deploy the parallel `arcade_duel_test` results/outbox as the production design.** Phase 2 should extend the existing `arcade_duel_public_events` and `duel-operator-results` path. Existing OneSignal idempotency UUID logic should be reused. Keep staging-only Python tools as offline test scaffolding, not as a replacement service.

## Actual gaps

1. Operator endpoint takes scores from request body; it does not itself verify them against iScored approved evidence or submitted-at cutoff. `confirm_verified` is an operator assertion, not independent ingestion.
2. Operator endpoint currently handles only **two nonnegative score inputs**; missing-score Ghost/no-show outcomes and late approvals require explicit policy and server evidence reconciliation.
3. The completed-event push is initiated as part of operator finalization, not a proven Friday 9 AM automatic scheduler.
4. Public announcement endpoint does not accept completed events; result announcement is implemented separately in operator-results.
5. The deployed operator function sends `event.result_detail` as push body, not Phase 2 deterministic Roast Roulette copy.
6. Provider idempotency key exists, but ambiguous network timeout, durable claim/retry, and reconciliation need focused review of deployed RPC implementations before changing behavior.

## Minimal finish plan

1. Inspect `arcade_duel_finalize_verified`, `arcade_duel_claim_public_push`, `arcade_duel_publish_state` SQL definitions (read-only) and the existing iScored evidence workflow.
2. Add verified evidence resolution to the **existing** operator result path, preserving approved timestamps and preventing fabricated scores.
3. Add deterministic Roast Roulette copy to existing completed event's result detail or push renderer; preserve existing stable event key.
4. Make Friday 9 AM ET scheduling and unresolved-approval hold explicit.
5. Test with staging fixtures and no-send push; seek approval for any live deploy.

**Caution:** GitHub `duel-supabase-adapter.js` currently carries a DRAFT/NOT LOADED header. Actual deployment was verified by querying live Edge Function metadata and source, not by assuming the GitHub draft is mounted.
