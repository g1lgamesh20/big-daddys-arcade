# Staging Duel worker orchestration checkpoint — 2026-12-04

**Scope:** Draft PR #126, staging design only. No OneSignal request, live push, production deployment or service-role credential introduced.

## New code

- `tools/duel_staging_worker.py`: `StagingOnlyDuelWorker` orchestrates trusted result retrieval, both-verified validation via `preview_result`, compare-and-set message freeze, UUID4 claim token, atomic claim, frozen-copy readback, and injected `NoSendWorker` simulation.
- `tools/test_duel_staging_worker.py`: 12 unit tests using a fake adapter; covers simulated acceptance/rejection/ambiguous timeout, missing events, Ghost blocking, pre-frozen rows, freeze/claim races, wrong-event claim, changed copy, failed acknowledgement, and invalid winner.

## Safety boundaries

This worker has **no real Supabase adapter**. Its injected adapter methods are `fetch_unfrozen_result`, `freeze`, `claim`, `read_claimed`, `ack`, `fail`, and `hold`. The test fake proves Python control flow, **not** service credentials, row-level permissions, transactional guarantees, or actual OneSignal delivery.

The trusted adapter must independently verify approved evidence and catalog game mapping. The existing database `freeze_result_outbox` trusts service callers; it does not verify evidence itself.

The worker currently handles **only new, unfrozen, both-verified** results. Previously frozen retry handling is intentionally out of scope, as is any Ghost or no-submissions result.

## Integration risks to resolve before connecting credentials

1. A database claim function returns the oldest available event, not necessarily the just-frozen event. The worker detects mismatched event keys and holds the unexpected claim; a future `claim_result_outbox_for_event` RPC would be cleaner.
2. Provider acceptance followed by a worker crash remains ambiguous. The staging hold mechanism protects explicit timeouts, but automatic lease recovery is not a guarantee of exactly-once external delivery.
3. A trusted real adapter must use service-only database functions, server-generated claim tokens, and readback under appropriate privileges.
4. Late score approvals, fair-notice windows, server-clock finalization, and operator review must be resolved before live delivery.
