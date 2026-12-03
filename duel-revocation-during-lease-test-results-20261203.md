# Duel private target revocation during an active delivery lease — staging checkpoint (2026-12-03)

**PASS** in rollback-only staging project `ndpqwuqphxezbrvqboyw`:

1. Loaded all seven draft SQL schemas inside a single transaction.
2. Created synthetic pending Duel between two verified staging Player Pass accounts and one invitation outbox event.
3. Added one active private subscription for the intended opponent.
4. As service role, claimed the outbox event and obtained a valid lease.
5. `arcade_duel_private_targets(event_key,lease_token)` returned **one** target before revocation.
6. `arcade_duel_service_revoke_push(subscription_id,reason)` returned **true**.
7. Re-running the target lookup with the **same still-active lease** returned **zero** targets.
8. Ended with `ROLLBACK`; no persistent changes or OneSignal sends.

**Interpretation:** the routing RPC correctly filters a revoked subscription at lookup time, even after an outbox claim. This is **not** a proof of atomic revocation versus an actual network send: a worker could still race if revocation occurs after lookup and before the OneSignal API request. Real delivery must minimize this gap, recheck immediately before send, and support provider-side opt-out. No production writes.
