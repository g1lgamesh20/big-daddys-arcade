# Service revocation of pending Duel push requests — 2026-12-03

Updated `duel-private-push-revocation-review.sql` so the service-role revocation function cancels pending enrollment requests for the specified subscription ID, even when no active subscription mapping exists. It stores the operator reason on the rejected request, then revokes any active mapping. Existing role gate remains service-role-only.

**Rollback-only staging test PASS** on `ndpqwuqphxezbrvqboyw`: authenticated verified Player Pass creates pending request; service role revokes the ID; late service-role approval of the now-rejected request returns false. All seven SQL drafts were loaded inside one transaction and ended with `ROLLBACK`. A first test attempt encountered a transient connection failure; retry completed successfully.

**Not tested in this checkpoint:** direct authenticated caller denial against this revised function (existing role checks and grants remain), actual OneSignal ownership validation, provider-side opt-out, or any notification delivery. Production untouched.
