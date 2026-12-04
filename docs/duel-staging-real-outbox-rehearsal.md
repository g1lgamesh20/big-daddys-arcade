# Duel real staging outbox rehearsal — 2026-12-04

Environment: **staging only**, Supabase project `ndpqwuqphxezbrvqboyw`, schema `arcade_duel_test`. No production modifications, OneSignal calls, or user notifications.

## Executed in one rolled-back transaction

1. Inserted a synthetic terminal Duel `00000000-0000-4000-8000-000000000094` (FO vs RDG, Angler Dangler ID 50217) and both-verified result (FO=200, RDG=11,400).
2. Confirmed the result/outbox join and `opponent_win` consistency.
3. Froze the deterministic Roast Roulette announcement through the **actual** `freeze_result_outbox` staging function:
   - Title: `⚔️ BIG DADDY'S ARCADE — DUEL UPDATE!`
   - Body: `BACKFIRE! FO WROTE THE CHALLENGE. RDG WROTE THE OBITUARY. GAME OVER! FO: 200 | RDG: 11,400.`
   - Provider key: `duel-notification:duel-result:00000000-0000-4000-8000-000000000094`
4. Verified second freeze attempt returned false.
5. Claimed with worker token ending `0041`; second token ending `0042` received no event.
6. Wrong-token acknowledgement returned false. Correct-token acknowledgement used **simulated provider ID** `NO-SEND-SIMULATED` and returned true.
7. A third claim returned no event.
8. Rolled back the transaction. Separate read confirmed **zero Duels, zero results, zero outbox events** remain.

## What this proves and does not prove

This is a real database function integration test, but **not yet a persistent service worker**: the verified result and copy were provided by a controlled test script. It proves the SQL functions work together for this synthetic both-verified case, not that production score ingestion, game lookup, scheduling, push delivery or provider deduplication are complete.

The simulator's mock provider ID is not an actual OneSignal acknowledgement. The rollback means no delivered event was persisted.

## Remaining blockers

- Trusted service-side orchestration from validated iScored evidence and game catalog to database freeze, using server-generated claim tokens.
- Safe server-time finalization, late-approval reconciliation and grace period before any Ghost/Chicken outcome.
- OneSignal provider idempotency and ambiguous-delivery reconciliation; no live push before review.
- End-to-end failure injection across separate transactions, permissions and operator dead-letter review.
