# Duel selection catalog — staging test results (2026-12-02)

**All tests rollback-only.** Staging project `ndpqwuqphxezbrvqboyw`. Base schema, issuance schema, and catalog RPC draft were assembled inside a transaction ending with `ROLLBACK`; no persistent deployment.

## Passed
- Verified staging Player Pass actor can retrieve a list of eligible opponent accounts.
- Verified actor can retrieve a seeded eligible game.
- A second seeded game marked ineligible is not returned.
- An authenticated but unverified actor is denied access to **both** catalog RPCs.
- An anonymous database role is denied access to **both** catalog RPCs.

## Limits
- The eligible game used in the test is a synthetic fixture, **not a validated iScored game**.
- These are simulated database roles/JWT claims, not browser-authenticated sessions.
- Listing handles to other verified players requires operator review.
- The UI adapter now exposes the three composer methods but has not been loaded in the production page.
- Actual iScored catalog ingestion, real Player Pass identity alignment, concurrency, OneSignal delivery, and operator policy approval remain outstanding.
