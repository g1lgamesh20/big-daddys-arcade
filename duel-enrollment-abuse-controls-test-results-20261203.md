# Duel enrollment abuse controls — rollback-only staging results (2026-12-03)

Hardened `duel-private-push-enrollment-review.sql`:
- A partial unique index prevents two pending requests from sharing a subscription ID.
- An advisory transaction lock serializes attempts against the same ID.
- A different verified Player Pass cannot submit a competing pending claim.
- Retrying the same account/ID is idempotent.
- Each verified account can create at most five *new* enrollment requests in a rolling 24-hour window.
- No client-side request activates a push subscription.

## Test
Ran all five draft schemas in a transaction on staging `ndpqwuqphxezbrvqboyw`, impersonating two distinct active staging Player Pass accounts with authenticated JWT claims. Checked first request, same-user retry, cross-user conflict, five new requests and sixth rejection, and absence of any activated subscription. **All passed**; ended in `ROLLBACK`.

## Caution
This is request throttling, not OneSignal ownership proof. The five-per-day limit is a provisional anti-spam policy for operator review, not a final approved product rule. An account with a previously rejected request cannot currently resubmit the same ID through this function; review this recovery flow before deployment. The check does not replace trusted provider verification, private/shared device classification, consent, revocation, or actual delivery testing. No production writes or push sends.
