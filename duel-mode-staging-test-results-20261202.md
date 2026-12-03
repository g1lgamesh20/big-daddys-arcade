# Duel Mode — staging transaction smoke tests (2026-12-02)

**Scope:** `ndpqwuqphxezbrvqboyw` staging only. The SQL in `duel-mode-staging-schema-review.sql` was executed inside transactions with its final `commit` replaced by `rollback`. The tests created temporary Duel records against existing staging test Player Pass users, then rolled everything back. **No persistent schema or Duel records were installed. No production writes or notifications.**

## Verified passes
1. `arcade_duels` RLS was enabled inside the test transaction.
2. `authenticated` had no direct SELECT privilege on the Duel table.
3. `authenticated` had EXECUTE privilege on the pending-list RPC.
4. A nonexistent authenticated Player Pass user was denied both list and response RPCs.
5. A verified challenger could not see the opponent's pending Duel.
6. The verified opponent could list their pending Duel.
7. The verified opponent could accept it.
8. A second response attempt was rejected.
9. Accepted Duel no longer appeared in pending list.

## Next tests before deployment
- Anonymous RPC execution and direct table writes.
- Explicit non-owner response attempt.
- At/after 9 PM Eastern deadline and DST boundary.
- Revoked Player Pass behavior.
- Race conditions and idempotent issuance.
- Security advisors and full role/grant review.
- Reconcile the staging Player Pass schema with the actual production identity implementation.
- Test browser auth flow, notifications, inbox rendering, and scores.

**Note:** These tests used a simulated JWT subject through SQL session settings; they do not replace a real browser authentication or penetration test.

## Additional rolled-back authorization tests (continuation)

All of the following passed using simulated SQL role/JWT sessions and temporary staging records:

- A verified challenger could not respond to the opponent's Duel.
- Invalid response strings and SQL NULL decisions were rejected.
- A Duel with a response deadline already in the past rejected acceptance.
- Revoking the challenged player's Player Pass blocked both pending-list and response RPCs.
- The `anon` database role was denied EXECUTE on both RPCs.

The first non-owner test attempt was corrected to use a test UUID stored in a transaction-local setting; direct table SELECT was correctly blocked by table privileges. The corrected test passed.

**Still unverified:** real browser sessions, concurrent response races, exact Eastern cutoff/DST calculation at issuance, challenge creation, direct-write matrix, notification delivery and production identity compatibility.
