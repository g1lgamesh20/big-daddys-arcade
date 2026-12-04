# Staging Duel finalization: concurrency checkpoint (2026-12-04)

Environment: **staging only** (Supabase project `ndpqwuqphxezbrvqboyw`), isolated schema `arcade_duel_test`. This is not production deployment.

## Actual simultaneous-worker test

1. Inserted one synthetic accepted Duel with a past cutoff, no approved evidence, and a unique UUID ending in `0099`.
2. Issued **two concurrent** independent SQL calls, each invoking `arcade_duel_test.finalize_from_evidence` for the same Duel inside a transaction.
3. Both calls completed successfully. Verified persisted state: `expired`, **exactly one** result row, **exactly one** result-outbox row.
4. Deleted the synthetic outbox/result/Duel records; verified all three tables returned to zero rows.

The function acquires a `FOR UPDATE` row lock before evaluating status. The result and outbox tables also have uniqueness constraints on Duel ID. This test demonstrates the desired database outcome for two concurrent expiration workers; it does **not** prove all scheduling races or external push exactly-once delivery.

## Remaining blockers

- Test simultaneous finalization with **both approved scores** and verify the winning evidence IDs.
- Wire ingestion of validated, non-corrected journal entries via a trusted service-only process. The current validator is read-only and operator corrections are quarantined.
- Do not expose the old staging-only `finalize(... raw score ...)` prototype as a production interface.
- Replace caller-provided `p_now` with server time in production to prevent premature cutoff manipulation.
- Implement atomic outbox claiming, lease/retry and provider acknowledgement. Exactly-once database queuing is not exactly-once push delivery.
- Resolve operator corrections and late approvals against the immutable-finalization policy.
- Review production schema dependencies, identity mapping and RLS before migration.

## Both-verified simultaneous-worker checkpoint

Two independent SQL calls concurrently invoked `finalize_from_evidence` for one synthetic accepted Duel with FO=11,400 and RDG=200. Both requests completed. Persisted outcome: `completed`, `both-verified`, FO winner, both expected score IDs, one result and one outbox event.

Synthetic Duel, result, and outbox rows were cleaned up. Two evidence records (`staging-concurrent-fo`, `staging-concurrent-rdg`) remain in staging because the immutable-evidence trigger correctly refuses deletion. They are test-only IDs.

This verifies persisted state, not each worker's return value, and does not prove exactly-once external delivery.
