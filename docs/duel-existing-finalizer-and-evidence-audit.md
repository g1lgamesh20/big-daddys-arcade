# Existing production Duel result finalizer audit — 2026-12-04

**Read-only production inspection**: Supabase `jrqzwlowxofnyqpmjgkg`; no production mutations, notifications, or deployments.

## Existing finalization logic
`public.arcade_duel_finalize_verified(duel_id,challenger_score,opponent_score,operator_id)`:
- checks active operator admin;
- locks accepted Duel `FOR UPDATE`;
- requires `now() >= score_deadline`;
- computes winner/tie from two supplied nonnegative scores;
- inserts `arcade_duel_public_events` with key `duel-public:<uuid>:completed`, scores, result detail, winner; conflict ignored;
- marks Duel completed.

`duel-operator-results` Edge Function authenticates operator, invokes that RPC and sends the completed event's `result_detail` via OneSignal with stable UUID derived from event key.

## Existing state announcements
`arcade_duel_publish_state` trigger inserts issued/accepted/declined public events. `arcade_duel_claim_public_push` atomically leases these for five minutes. The separate completed-result sender is already deployed.

## iScored evidence caution
`tools/iscored_submission_evidence_audit.py` on main explicitly says public `date` has behaved like approval time in controlled tests and original submitted-at semantics remain unverified. `tools/check_iscored_recent_approval.py` warns that absence from the public API does not prove pending or denied. **Do not silently treat public `date` as authoritative original submission time.**

## Concrete reuse implementation
`tools/duel_existing_event_roast_preview.py` now maps the actual production event key and fields into existing deterministic `duel_announcement_copy.announcement`. Ten offline tests exercise wins, ties, Backfire, deterministic copy and rejection guards. This is a preview only, not live delivery.

## Minimal remaining work
1. Establish a trustworthy original submission-time and approval evidence source, or retain operator review with documented proof. Preserve the Friday 9 AM Eastern schedule as a target, not a reason to publish unverifiable outcomes.
2. Use existing completed event and push path to render Roast Roulette. Ensure immutable copy and safe retry semantics before activation.
3. Decide how a one-sided or no-score Duel should be represented; existing finalizer requires both scores and cannot legitimately infer Ghost from an absent public score.
4. Rehearse the production-shaped path in staging with no sends. Production changes require explicit approval.
