# Staging notification claim / lease checkpoint — 2026-12-04

**Staging only:** Supabase project `ndpqwuqphxezbrvqboyw`, schema `arcade_duel_test`. No OneSignal call was made.

Migration `staging_duel_outbox_claim_lease_ack_preview` added `claim_token`, `lease_until`, `attempt_count`, `last_error`, `frozen_title`, and `frozen_body` to `result_outbox`. Service-role-only, security-invoker SQL functions:

- `claim_result_outbox(worker_token uuid, lease_seconds integer)` uses `FOR UPDATE SKIP LOCKED` and requires frozen copy, no delivery, an expired/absent lease and fewer than eight attempts.
- `fail_result_outbox(event_key, token, error)` releases a matching live claim.
- `ack_result_outbox(event_key, token, provider_id)` marks a matching live claim delivered.

## Observed tests

1. Inserted a synthetic Duel/result/outbox event and frozen placeholder text.
2. Two concurrent claim calls with the **same worker token** returned exactly one event and one empty response. (A follow-up must test distinct worker tokens, lease expiry, and provider ambiguity.)
3. Simulated a failed send: released the claim, then successfully reclaimed with another token at attempt #2.
4. Simulated provider acknowledgement with `SIMULATED-ACK-NO-PUSH`; subsequent claim returned zero events.
5. Deleted synthetic outbox/result/Duel. All three tables were verified empty.

**No push was sent.** A provider acknowledgement is not proof that the recipient saw a notification. A worker crashing after provider acceptance but before acknowledgement can still cause duplicate sends: production needs provider-side idempotency, a stable notification ID, and a reconciliation policy. The current claim function accepts a worker-supplied token and is a staging prototype; production should use server-generated random claim tokens and freeze message copy transactionally. Claims are only available for pre-frozen messages. The existing two immutable synthetic evidence records from earlier tests remain in staging.

## Remaining before live use

- End-to-end staging worker with no-op provider and a distinct-token concurrent test.
- Define late-approval reconciliation and safe cutoff logic; caller-supplied finalization time is unsafe.
- Provider idempotency/ambiguous timeouts, retry backoff, dead-letter review, and operator visibility.
- Review permissions and API exposure before any production migration.
