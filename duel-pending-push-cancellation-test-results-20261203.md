# Duel pending enrollment cancellation — staging checkpoint (2026-12-03)

Reviewed existing dormant Player Pass integration and the current OneSignal announcement sender. The announcement sender uses a broadcast segment; **that pattern must never be copied into private Duel notifications**.

Updated `duel-private-push-revocation-review.sql` so a verified player may cancel a pending enrollment request even if no active subscription mapping exists. Updated `duel-private-push-enrollment-review.sql` so a cancelled/rejected request is not reported as a successful idempotent retry. The approval RPC already requires `status='pending'`, so cancelled requests cannot be approved later.

**Rollback-only staging PASS:** create synthetic pending request; authenticated player cancels it; same request retry returns false; service-role late approval returns false. Combined all seven review drafts inside a transaction on staging project `ndpqwuqphxezbrvqboyw` and ended with `ROLLBACK`. During testing a SQL function closing delimiter was malformed; corrected to an explicit `$revoke$` delimiter and reran successfully.

No real OneSignal ownership proof, push delivery, provider-side unsubscribe, or persistent schema deployment was performed. Pending requests cannot be automatically reinstated; explicit secure re-enrollment workflow remains a launch decision.

**Critical:** live site and production Supabase untouched. Private Duel pushes must use exact verified recipient subscriptions, never `included_segments: ['All']`.
