# Duel private push targeting — staging test results (2026-12-03)

**PASS — rollback-only staging test**, project `ndpqwuqphxezbrvqboyw`.

Assembled the base Duel schema, issuance draft, notification claim/ack draft, and `duel-private-push-targets-review.sql` inside a single transaction. Created one synthetic pending Duel and a claimed notification event, then registered four simulated subscription records:
- Correct recipient's active **private** subscription — eligible
- Correct recipient's active **shared-tablet** subscription — excluded
- Correct recipient's inactive private subscription — excluded
- Different player's active private subscription — excluded

The service-role-only `arcade_duel_private_targets` returned **exactly one** target for a valid lease, and **zero** for a forged/invalid lease. An authenticated player role was denied access.

No persistent staging or production schema changes; no OneSignal calls.

## Important limitations
- Device classification and subscription ownership are **test fixtures**, not real-world verified subscriptions.
- Production needs a secure, consent-aware enrollment process that proves a subscription belongs to the verified Player Pass account; browser-supplied `user_id` or `device_kind='private'` alone is not sufficient.
- Shared arcade tablets must be excluded by trusted server-side device classification, not an untrusted client flag.
- Recheck status and target immediately before sending, but note that races remain possible.
- No broadcast fallback when no private targets are available.
- Provider-level idempotency and delivery/error handling remain untested.
- The SQL draft has no public enrollment function and cannot send a notification.

**Do not enable live Duel issuance until fair notice, verified private routing, and operator approval are complete.**
