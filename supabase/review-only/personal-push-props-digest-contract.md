# Two-hour Give Props digest — review only

## Implemented draft
- `personal-push-props-digest.js` is a pure planner that groups eligible, pending `medal_props` outbox rows by canonical recipient handle and produces one summary per recipient.
- Rows must be after activation cutoff, have a due time at least two hours after the original reaction, and be due as of the supplied trusted clock. Duplicate source keys collapse; conflicting duplicate identities fail closed. A bounded page is required.
- Unit tests cover grouping, two recipients (DON/VJG as fictional test fixtures only), not-yet-due, already-sent, pre-activation, invalid inputs and duplicate keys.

## NOT implemented — do not enable
- Atomic reservation of all digest source rows and recipient binding, multi-worker concurrency safety, crash recovery, stable digest idempotency keys, provider send and finalization, moderation recheck, user preference gating, scheduling, and partial-failure recovery.
- The immediate notification worker intentionally excludes `medal_props`; this planner must not be wired to it as though it were a complete sender.
- Current score approval semantics and authenticated server fetch remain unresolved. No live sends or staging/production writes.

## Draft atomic database reservation
- Added review-only SQL: `personal-push-props-digest-rpc.sql` (not executed). Private digest headers and unique item membership; service-role-only claim and finish RPCs.
- Claim serializes by locking a recipient Player Pass row with `FOR UPDATE SKIP LOCKED`, then reserves all due Props for that recipient in one transaction. Oversized batches are held rather than split.
- Finish transitions reserved digest and items together. Unknown provider outcomes remain reserved, with no automatic retry.
- SQL is NOT staging integration-tested. Permissions, concurrency, crash handling, provider delivery, preference gating and moderation rechecks still require review before activation.
