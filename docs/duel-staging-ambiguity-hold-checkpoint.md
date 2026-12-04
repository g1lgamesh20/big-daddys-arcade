# Staging Duel delivery ambiguity hold — 2026-12-04

**Staging only**: `ndpqwuqphxezbrvqboyw`, schema `arcade_duel_test`. Production and OneSignal untouched.

Migration `staging_duel_outbox_ambiguous_delivery_hold` adds:

- `delivery_hold_reason`: a held event is excluded from all claim attempts, even after its lease expires.
- `provider_idempotency_key`: unique, stable identifier derived from the immutable event key, reserved for a future provider adapter.
- `freeze_result_outbox(event_key,title,body)`: service-role-only one-time freeze before first claim, setting a stable provider idempotency key. Repeated freezes fail rather than overwrite copy.
- `hold_result_outbox(event_key,claim_token,reason)`: service-role-only transition for ambiguous provider outcomes; stale tokens cannot hold another worker's event.
- `claim_result_outbox` updated to exclude held events and require a frozen message and stable provider key.

## Test evidence

A transaction inserted a synthetic finalized Duel and outbox event, froze copy, claimed it, placed it on hold due to an ambiguous timeout, then attempted a claim with another worker token. The final row showed the hold reason, stable idempotency key and attempt count 1. The entire fixture was **rolled back**, leaving no test Duel rows.

## Critical caveats

- A stable idempotency key **in our database** does not guarantee OneSignal will deduplicate delivery. The actual provider request must support and correctly use that key, or the worker must reconcile provider acceptance before retry.
- The existing `fail_result_outbox` function still releases explicit rejection; the caller must never classify an ambiguous timeout as an explicit rejection.
- No operator hold-resolution function exists yet: this is intentionally fail-closed until review workflow is designed.
- `freeze_result_outbox` currently trusts a service caller's copy. A trusted worker must validate the result, score evidence, approval grace and game title before freezing.
- Caller-supplied finalization time and late-approved scores remain release blockers.

No push was sent. No production deployment occurred.
