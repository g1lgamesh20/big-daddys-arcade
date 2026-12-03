# Duel private push enrollment — staging test (2026-12-03)

Added `duel-private-push-enrollment-review.sql` on the isolated Duel branch. The draft allows an authenticated active staging Player Pass account to submit a request for a OneSignal subscription ID. The RPC derives `requester_user_id` from `auth.uid()`, accepts no caller-supplied user ID or device classification, and creates only a **pending** request. It never activates a subscription.

## Rollback-only staging verification
Ran the base Duel, issuance, notification worker, private-targeting, and enrollment drafts in one transaction on staging project `ndpqwuqphxezbrvqboyw`. Set a verified staging Player Pass identity and authenticated role, submitted a synthetic subscription ID, and checked:
- Exactly one pending enrollment request exists.
- Zero active/approved push subscription mappings were created.

**PASS.** Transaction ended with `ROLLBACK`. No OneSignal call and no production writes.

The initial test attempt failed because a temporary test table was not readable under the authenticated role. The fixture was corrected to set the JWT subject before switching roles; the corrected test passed.

## Remaining security requirements
The enrollment request is **not** proof of subscription ownership. Trusted backend verification against OneSignal and server-side device classification must precede any approval. There is no approval RPC in this draft. Do not treat a client-supplied subscription ID as trusted, and do not infer private device status from browser flags. Avoid broadcast fallback when no private subscription is verified. Consider request rate limiting, revocation, and consent/opt-out before launch.

**Status:** draft branch only; no permanent deployment.
