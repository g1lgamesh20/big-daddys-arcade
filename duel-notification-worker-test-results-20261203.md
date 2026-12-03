# Duel notification worker — rollback-only staging test (2026-12-03)

## Tested
Executed base Duel schema, issuance draft, and `duel-notification-outbox-worker-review.sql` in one transaction against staging `ndpqwuqphxezbrvqboyw`. Inserted one synthetic pending Duel and a targeted invitation outbox event. Tests used temporary JWT role claims and `SET LOCAL ROLE`; the transaction ended with `ROLLBACK`.

**PASS**
1. Authenticated player role cannot claim private outbox notifications.
2. Service-role claim returns exactly one pending invitation event.
3. A second claim during the lease returns zero events.
4. Acknowledging with the claimed lease token succeeds.
5. Acknowledged event is not claimed again.

## Guardrails
- No OneSignal API calls, no push delivery, and no permanent staging or production changes.
- Claim/ack functions check `auth.role()='service_role'` and grant EXECUTE only to service_role.
- Claim filters for pending, unexpired Duels with matching recipient user ID; uses `FOR UPDATE SKIP LOCKED`, a two-minute lease, and five-attempt cap.
- Acknowledgment requires the exact active lease token.
- Database acknowledgment is **not** proof of device delivery.
- Worker must use a provider-level idempotency key and confirm recipient still eligible immediately before sending.
- Never route a Duel push to a shared-tablet subscription.

## Outstanding
Real OneSignal targeting, reliable player-to-subscription identity mapping, concurrent independent-session tests, retry/dead-letter monitoring, cancellation race review, approved fair-notice rules, and operator go/no-go. This draft does not install a sender or schedule reminders.
