# Personal Push — Unresolved Medal Event Reconciliation (REVIEW ONLY)

**Status:** Design checkpoint, not an implemented quarantine service. Do not deploy or enable delivery.

## Why this exists
A social event may reference a score absent from the current verified Top-3
snapshot. That absence does not establish whether the score is pending iScored
approval, removed, displaced by a newer score, or missing because the feed was
incomplete. Advancing the cursor would permanently discard potentially valid
events. Blindly waiting forever could stall the entire stream.

## Safe current behavior
- Stop the affected stream before enqueue or cursor advance.
- Preserve the event ID and cursor; do not send, suppress, or requeue it.
- Other streams already checkpointed independently are not rolled back.
- Do not classify an absent score as approved, rejected, or displaced based on
  an untrusted client snapshot or historical medals.json alert.

## Proposed review-only quarantine design
1. Trusted server captures a bounded event and source provenance (source fetch
   time, verified feed digest, approval contract, moderation state), with no
   device secrets or notification credentials.
2. Persist an immutable quarantine record keyed by stream + event ID. States:
   pending_review, verified_eligible, verified_ineligible, needs_operator.
3. Only a trusted reconciliation job can resolve the event using independently
   authenticated complete iScored data and current moderation.
4. For verified_eligible: enqueue idempotently, then advance the cursor.
5. For verified_ineligible: record reason and authoritative evidence before
   advancing the cursor; never send.
6. For ambiguous evidence: hold cursor or require explicit operator decision.
   Never auto-skip on elapsed time alone.
7. Checkpoint and quarantine state changes need atomic transactional semantics
   or an idempotent replay protocol; otherwise crashes can lose events.
8. Before delivery, independently recheck active Player Pass, current
   subscription, user preference, score approval, medal ownership, moderation,
   and actor != recipient.

## Required verification before implementation
- Confirm exact iScored API semantics for approved versus pending scores.
- Confirm whether the full feed includes historical/displaced scores and
  whether deletion/rejection can be distinguished.
- Confirm score IDs are immutable and score ownership is stable.
- Test delayed approvals, displacement, hidden comments, deleted reactions,
  self-notifications, duplicate events, concurrent workers, and crash recovery.
- Preserve two-hour Give Props batching; the current worker does not send Props.

**Release gate:** No live sends or production schema changes until operator
approval, staging tests, and explicit evidence of trusted source semantics.
