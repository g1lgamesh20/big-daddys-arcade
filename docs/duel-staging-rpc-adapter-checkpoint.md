# Staging Duel RPC adapter checkpoint — 2026-12-04

Staging Supabase project `ndpqwuqphxezbrvqboyw`, schema `arcade_duel_test`. No production changes and no OneSignal sends.

## Database migrations

- `staging_duel_verified_unfrozen_read_rpc`: service-role-only `peek_unfrozen_verified_duel_result()` joins terminal Duel, result and outbox, checks score/winner consistency, excludes previously frozen/claimed/delivered/held events, and returns one eligible both-verified event.
- `staging_duel_claimed_copy_read_rpc`: service-role-only `read_claimed_result_outbox(event_key,worker_token)` returns frozen title/body and provider key only for the current matching token with a live lease.

Both are `SECURITY INVOKER` and EXECUTE is revoked from public/anon/authenticated.

## Python adapter

`tools/duel_staging_rpc_adapter.py` implements the seven operations required by `StagingOnlyDuelWorker` using an **injected RPC callable**. It imports no Supabase SDK or HTTP client, embeds no credentials, and has no live connection. `tools/test_duel_staging_rpc_adapter.py` adds eleven unit tests.

## Real staging SQL verification

One transaction created a synthetic completed Duel and verified result, then asserted: eligible peek returns one event; after freezing, peek returns zero; targeted claim returns one; wrong-token read returns zero; correct-token read returns the frozen copy and stable key. All assertions passed and transaction was rolled back.

## Remaining release blockers

- The peek RPC checks the **finalized result row**, not independently that referenced score IDs were ingested from approved iScored evidence. The trusted ingestion/finalization pipeline and its approval reconciliation must be verified before live delivery.
- No actual RPC transport has been connected to the Python adapter. No end-to-end process across persistent transactions has been executed.
- No live OneSignal idempotency verification, delivery reconciliation, operator review, safe retry, or Ghost/Chicken grace-period policy exists yet.
- No production deployment is authorized.
