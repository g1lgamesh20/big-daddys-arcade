# Duel issuance — rollback-only staging smoke tests (2026-12-02)

All tests were executed in transactions ending in ROLLBACK on staging `ndpqwuqphxezbrvqboyw`; nothing was permanently deployed or sent.

- **PASS:** An unverified authenticated caller cannot issue a Duel.
- **PASS:** The operator issuance gate defaults to OFF and blocks verified callers.
- **PASS:** Default 24-hour minimum notice blocks a Wednesday 11:47 PM Eastern invitation for the next Thursday's 9 PM response deadline (less than 24 hours' notice). This is a proposed safeguard, **not an approved operator rule**.
- **PASS:** With temporary test-only configuration of one-hour minimum notice and issuance ON, two staging test Player Pass users and a seeded test game can issue a Duel.
- **PASS:** Duplicate open challenge is blocked by the provisional one-open-Duel limit.
- **PASS:** Self-challenge and missing oath are rejected.
- **PASS:** Server-calculated dates for the temporary Wednesday-night test: target Thursday Dec 3, 2026; response deadline Dec 4 02:00 UTC (Thu 9 PM EST); score deadline Dec 4 05:00 UTC (Fri midnight EST).

**Limitations:** This does not prove concurrency behavior, catalog authenticity, OneSignal targeting, production Player Pass compatibility, or fair-notice policy suitability. The current open-Duel limit and minimum notice are provisional design defaults requiring operator approval. The server function currently lacks an idempotency key and transactional push outbox; do not deploy.

**Next:** Add idempotency and issuance event outbox, test DST and Thursday-created schedule, align actual iScored catalog, then seek operator decisions on fair notice and spam limits.
