# Duel result Edge Function integration status — 2026-12-04

**Branch-only code. Not deployed. No live push or database writes.**

## Implemented on branch

- `supabase/functions/duel-operator-results/index.ts`: existing production handler retained, with Friday 9 AM gate, approved iScored feed read, first eligible score matching, and canonical completed-event Roast Roulette text.
- `verification.ts`: pure Central/Chicago timestamp interpretation, first in-window attempt, and operator score equality verification. Naive DST fall-back ambiguity fails closed.
- `roast.ts`: deterministic SHA256 selection matching Python Roast Roulette variants for challenger win, backfire and tie. Uses persisted event winner/scores, refuses already claimed/delivered events.
- `verification.test.mjs`, `roast.test.mjs`: no-send Node runtime tests, run by `.github/workflows/test-duel-edge-verification.yml`.
- Existing OneSignal idempotency key and event table are preserved.

## Release blockers — do not deploy yet

1. **End-to-end mocked Edge Function test**: module unit tests do not prove operator authentication, RPC ordering, push error handling or no-send behavior across the full handler.
2. **Live feed availability**: the endpoint and `scores` array format are grounded in existing `tools/update_legends.py`, but Deno Edge Function egress, latency and feed freshness have not been exercised. A missing approved row must hold, not mark a player Ghost.
3. **Result scheduling**: no Friday 9 AM scheduler is wired; the handler is operator-invoked. Time gate prevents early send but does not initiate it.
4. **No-show outcomes**: the existing two-score SQL finalizer supports winner/tie only. Ghost/double-no-show must wait for an approved reconciliation design; never invent a zero score.
5. **Concurrency**: existing provider idempotency is preserved, but there is no atomic push claim in the current result handler. Need duplicate-invocation no-send test and a safe claim strategy.
6. **OneSignal copy persistence**: Roast Roulette is generated from immutable completed-event scores but not yet frozen in a persisted announcement field. Review crash/retry behavior before deploying.
7. **Existing production Duels** must not be finalized as test data.

## Verified

The previous Node verification workflow and Python Duel policy workflow were green at commit `856a1f30`. Later runs including Roast Roulette tests were pending at the time of this checkpoint.

## Safe next action

Run mocked end-to-end Edge Function tests and fix concurrency/delivery behavior. Then prepare a minimal production deployment review, obtain explicit approval, and deploy without altering existing Duel records.

## Concurrent push protection (branch only)

The handler now conditionally sets `push_claimed_at` on the existing unique completed-event row, only if both `push_claimed_at` and `push_delivered_at` are null. The database's atomic UPDATE ensures one request claims the event. All others return `already-claimed` without sending. Provider request keeps the canonical deterministic OneSignal idempotency key. A timeout leaves the claim held for operator reconciliation; **never clear it blindly**, since OneSignal may have accepted the notification.

This is a conservative **at-most-one-attempt** design. A provider failure can leave an announcement unpushed until manually reviewed; it is not guaranteed delivery. Add end-to-end concurrent request simulation and review how to recover stuck claims before release. The new `claim.test.mjs` checks structural ordering only, not a real concurrent database transaction.
