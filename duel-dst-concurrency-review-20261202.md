# Duel Mode — Eastern DST scheduling tests (2026-12-02)

**Result: 5/5 passed.** Executed a read-only SQL query on staging `ndpqwuqphxezbrvqboyw`, using the same `America/New_York` date arithmetic as `duel-mode-staging-issuance-review.sql`. No schema, player, Duel or push changes.

| Case | Target Thursday | Response deadline UTC (9 PM ET) | Score cutoff UTC (Friday midnight ET) | Result |
|---|---|---|---|---|
| Before 2027 spring DST | 2027-03-11 | 2027-03-12 02:00Z | 2027-03-12 05:00Z | PASS |
| After 2027 spring DST | 2027-03-18 | 2027-03-19 01:00Z | 2027-03-19 04:00Z | PASS |
| Before 2027 fall DST | 2027-11-04 | 2027-11-05 01:00Z | 2027-11-05 04:00Z | PASS |
| After 2027 fall DST | 2027-11-11 | 2027-11-12 02:00Z | 2027-11-12 05:00Z | PASS |
| Issued on Thursday | 2027-03-25 | 2027-03-26 01:00Z | 2027-03-26 04:00Z | PASS |

The query derived the target Thursday from the Eastern calendar date and compared both deadline instants against independently specified expected UTC values. These tests validate the **date-arithmetic expressions**, not an end-to-end execution of the create RPC with a mocked server clock.

## Concurrent-request review

The draft uses a transaction-scoped advisory lock keyed by the authenticated challenger and a unique index on `(challenger_user_id, request_key)`. These are sound design elements for serializing one challenger's issuance, but **no actual two-session concurrency test has been run**. Sequential replay tests alone do not establish concurrent safety.

Before staging deployment: exercise two independent authenticated SQL sessions issuing (a) the same request key and (b) distinct request keys simultaneously; assert one Duel and one outbox event for identical requests, and compliance with the configured open-Duel limit for distinct requests. Review behavior after operator disables issuance or an opponent becomes ineligible, and ensure the browser can recover an uncertain response.

## Still blocked on

Approved minimum notice and open-challenge limits, authoritative iScored catalog IDs, real Player Pass mapping, OneSignal private delivery, and production authorization.
