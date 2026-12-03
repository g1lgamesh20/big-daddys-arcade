# Duel private notification ownership gate — design checkpoint (2026-12-03)

## Already implemented in review-only branch
- Service-role leased-outbox lookup returns only active private device subscriptions for the exact challenged player.
- A pending enrollment request cannot approve itself; service-only approval requires an external evidence reference.
- Revoked subscriptions and cancelled pending requests cannot be reactivated through stale approvals.
- Offline payload builder targets explicit subscription IDs and has **no send path**.
- Lock-screen content is now fixed generic copy, with no caller-supplied names, games or scores.

## Required before any real push
1. Verify the current OneSignal API response and subscription model against official documentation. Do not assume a subscription ID is a proof of ownership.
2. On a **trusted backend only**, retrieve provider subscription information with a server credential and compare it to an independently established Player Pass identity binding; document what identity fields are authoritative and how the binding was originally established.
3. Independently classify device as private versus shared arcade tablet, require user consent, and deny unknown classifications. A browser-supplied `private=true` flag is not sufficient.
4. Persist a verifiable audit reference without storing secrets. Reject mismatches, revoked passes, disabled push permissions, and stale provider subscriptions.
5. Immediately before any send, recheck Duel pending state, recipient identity, active consent, lease, and subscription mapping. Zero recipients means no send. Never use broadcast segments or aliases as fallback.
6. Provider idempotency, provider-side opt-out/alias removal, and end-to-end test on **test-only private devices** remain mandatory.

## Security caveat
The draft approval RPC currently accepts a textual evidence reference from a service-role caller; **it does not cryptographically validate evidence**. It must not be deployed or used to approve real subscriptions until the trusted verifier exists. The payload builder's `verified_private_ids` parameter is a caller contract, not independent proof.

## Tests
The existing GitHub offline safety workflow previously passed five tests. A sixth test for generic lock-screen text has now been committed; its GitHub run result is **not yet verified** at this checkpoint. No live notifications or production database writes.
