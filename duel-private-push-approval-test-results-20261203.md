# Duel private push approval — staging checkpoint (2026-12-03)

Added `duel-private-push-approval-review.sql`, a **draft** service-role-only approval/rejection RPC for pending private push enrollment requests. Approval requires a nonempty external provider-evidence reference and review reason, checks active staging Player Pass, refuses cross-account subscription reassignment, writes a private-only mapping, and records the review outcome. No approval can be performed by a browser authenticated role.

## Rollback-only staging test
Ran the six review SQL files together on staging project `ndpqwuqphxezbrvqboyw`. A verified Player Pass actor submitted a synthetic request. Tests verified:
- Authenticated player denied permission to approve.
- Service role cannot approve without evidence reference.
- Service role can approve once with a synthetic evidence reference.
- Duplicate approval returns false.
- Exactly one active private mapping created **within the test transaction**.

**PASS.** The transaction ended in `ROLLBACK`. No persistent staging/production changes, no OneSignal API calls, and no actual device ownership verified.

## Critical boundary
The SQL only checks that an evidence reference was provided; it **does not verify** the reference with OneSignal. A compromised service key or a poorly implemented service could falsely approve a shared tablet. A trusted backend must validate current OneSignal identity, ownership, private-device classification, and consent before invoking this function. Do not deploy or expose approval RPC until those controls are implemented and tested.

Remaining: real provider identity verification, revocation/opt-out, shared-tablet hard denylist, recipient recheck, provider idempotency, and end-to-end private push testing. Live Duel issuance remains disabled.
