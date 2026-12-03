# Duel push revocation — staging checkpoint (2026-12-03)

Added `duel-private-push-revocation-review.sql` with verified-authenticated self opt-out and service-role revocation functions. Both set `active=false` and `revoked_at`, excluding those subscriptions from existing private-target queries.

**Rollback-only staging PASS:** verified Player Pass account can revoke own active subscription, cannot revoke another player's; service role can revoke an active subscription. Staging project `ndpqwuqphxezbrvqboyw`, no persistent writes.

**Additional stale-approval safeguard:** updated the enrollment and approval drafts so a previously revoked subscription ID cannot be silently reactivated by a pending approval or new request. A first test caught a SQL source formatting defect (literal backslash-n inside a comment); corrected the source and reran. **PASS:** stale approval returns false for a revoked mapping. All test transactions rolled back.

**Outstanding launch blockers:** No real OneSignal ownership verification, no provider-side alias/subscription removal, no durable opt-out audit, no explicit safe re-enrollment after revocation, and no real device delivery test. This draft only changes local routing and is NOT a guarantee that the provider stops delivering unrelated pushes. Production untouched.
