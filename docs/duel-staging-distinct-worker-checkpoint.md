# Staging Duel outbox — distinct-worker lease and no-send checkpoint

Date: 2026-12-04. **Staging only**, project `ndpqwuqphxezbrvqboyw`.

## Database results

- Created one synthetic finalized Duel and one frozen outbox notification.
- Two concurrent calls to `claim_result_outbox` with **different** worker tokens: exactly one claimed the event, the other got no event.
- Artificially expired the winning lease (staging test manipulation only).
- The second worker successfully reclaimed the same event as attempt #2.
- Called the stale worker's acknowledgement before the new worker's acknowledgement; the persisted provider ID was the new worker's `SIMULATED-NO-PUSH`, confirming the stale worker did not overwrite the new claim.
- Deleted synthetic Duel, result, and outbox records. Verified all three tables empty.

No real provider call was made.

## No-send simulator

`tools/duel_no_send_worker.py` is intentionally disconnected from network, Supabase and OneSignal. It validates a frozen event and matching claim token, then returns one of:

- `SIMULATED_ACK` for simulated provider acceptance
- `SIMULATED_FAIL` for explicit simulated rejection
- `HOLD_FOR_RECONCILIATION` for ambiguous timeout, because the provider might have accepted it

The simulator **does not actually claim, send, acknowledge or mutate database records**. Its tests exercise local decision logic only.

## Remaining safety gaps

- The current staging database function automatically reclaims an expired lease, even if the previous worker suffered an ambiguous provider timeout. This is **not safe for production without stable provider-side idempotency and reconciliation**.
- Production should generate claim tokens server-side, persist provider idempotency keys and freeze message content before claiming.
- Approval reconciliation and server-time finalization remain prerequisites for Ghost/Chicken notifications.
- Operator review, backoff, dead-letter states and genuine OneSignal integration are still pending.
