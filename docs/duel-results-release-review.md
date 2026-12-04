# Duel Results Phase 2 — release review (NOT DEPLOYED)

This focused PR is review-only. Do not merge/deploy until the operator explicitly approves the rollout.

## Grounded production audit (read-only, 2026-12-04)
- Existing SQL `public.arcade_duel_finalize_verified` verifies operator role, accepted state and deadline; it **does not verify iScored evidence**. The Edge Function must do that before invoking it.
- Existing `arcade_duel_public_events` contains no accepted events for the two active Duels. A prior implementation incorrectly depended on such events for the opponent handle.
- The migration `20261204_duel_operator_evidence_identity.sql` adds an operator-gated, service-role-only canonical identity lookup. Apply it before deploying the Edge Function, after SQL review.
- `arcade_duels.game_id` is bigint, and `created_at`/`score_deadline` are timestamptz; the proposed RPC matches these types.
- `push_claimed_at`, `push_delivered_at`, `push_provider_id` exist in production; no new event columns needed.

## Validation and remaining blockers
- CI: Node no-send handler, verified feed timestamp, deterministic roast, and concurrent push claim tests. Confirm green for **latest commit**, not an earlier run.
- Production iScored API read access from Edge runtime is not yet tested; do not treat mock tests as proof.
- Confirm that iScored's approved feed contains all historical score submissions and original submission times, and that the API uses the documented Chicago timestamp format.
- Verify the service-role RPC privileges, schema access, and event claim PostgREST behavior in a nonproduction environment.
- Test release-time Friday 9AM Eastern and ensure the operator manually reconciles pending approvals before declaring a no-show.
- Current release supports **both-approved-score** winner/backfire/tie only. Ghost, Chicken, decline, and missing-score outcomes require separate reviewed logic; do not fabricate zero scores.
- No Friday 9AM scheduler is installed. This endpoint is operator invoked.
- A OneSignal timeout leaves a claim held. Operator must check provider status before any manual retry; no automatic claim reset.
- Dry run does not send, finalize, or mutate records.
- No production SQL migrations, function deployments, Duel updates, or OneSignal pushes performed in this review.

## Proposed release sequence (requires explicit operator approval)
1. Verify latest CI and rehearse staging environment using only fake Duel data.
2. Review and apply operator-only SQL migration to production.
3. Deploy Edge Function and invoke authenticated `dry_run:true` for a suitable test Duel after Friday 9AM ET.
4. Check the exact evidence IDs, names, scores, timestamp window and roast.
5. Separately authorize real result finalization and push after manual approval reconciliation.

## Production deployment record — 2026-12-04

Operator explicitly approved going live with verified-score Duel results ahead of Ghost/no-show support. Applied `duel_operator_evidence_identity` migration in production and verified SQL permissions: `service_role=true`, `anon=false`, `authenticated=false`. Deployed `duel-operator-results` Edge Function version **2**, ACTIVE, with `index.ts`, `verification.ts`, and `roast.ts`. Preserved existing `verify_jwt=false` configuration because the handler validates the operator's bearer token and active-admin status itself. Read-only production postcheck: two Duels remain accepted; zero completed events, zero claimed pushes, zero delivered pushes. No result finalization or notifications were triggered by deployment. Direct HTTP smoke test from this environment was unavailable (DNS resolution failed); authenticated dry-run and live iScored egress remain to be verified from the deployed runtime. The production function is deployed directly, but this PR remains a draft and has NOT been merged into GitHub main.
