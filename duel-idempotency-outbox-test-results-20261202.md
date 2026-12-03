# Duel creation: idempotency and notification outbox tests

**Staging only — rolled back.** On project `ndpqwuqphxezbrvqboyw`, executed the base Duel schema plus revised issuance draft in one transaction, seeded a fake eligible game and used two active staging Player Pass accounts. Set temporary issuance gate ON and one-hour notice solely inside the transaction.

## Passed
- A valid verified invitation request created exactly one Duel.
- Repeating the same UUID request key returned the same Duel ID and `replayed:true`.
- The retry did not create a second Duel or a second outbox event.
- Invalid game ID was rejected.
- One targeted `duel-invitation` event was stored with recipient UUID, not a public broadcast.

## Implementation
- Unique index on `(challenger_user_id, request_key)`.
- Advisory transaction lock serializes requests by challenger before lookup/issuance.
- Private, RLS-enabled outbox table with direct `anon`/`authenticated` privileges revoked.
- Browser composer generates a UUID and retains it on uncertain network errors for same selected rival/game.

## Not yet proven
Concurrent independent SQL sessions, DST boundary behavior, browser auth integration, outbox dispatch/delivery, actual iScored catalog, production Player Pass mapping, operator-approved rate limits/fair notice, or production readiness.

**No staging schema was persisted and no OneSignal messages were sent.**