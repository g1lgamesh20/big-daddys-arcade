# Duel notification full no-send rehearsal — 2026-12-04

The draft branch now contains `tools/duel_notification_rehearsal.py`, which composes:

1. `preview_result` to validate a terminal result and select the proper Duel outcome;
2. `announcement` to choose stable Roast Roulette copy and include verified scores;
3. a one-time frozen title/body and stable provider idempotency key **in memory only**;
4. `NoSendWorker` to model acceptance, explicit rejection or ambiguous timeout.

This is **pure Python, offline and non-mutating**. It does not read Supabase, execute SQL, claim the real outbox, persist a freeze, or contact OneSignal. A future trusted service worker must read a validated terminal result, resolve the game title, enforce approval reconciliation, freeze via `freeze_result_outbox`, claim, deliver and acknowledge using actual service-only operations.

Ten additional unit tests cover the composed flow, deterministic copy, three provider outcomes, and guards against delivered/held/claimed/already-frozen rows, invalid winners and unreconciled Ghosts.

## Production blockers

- Prove that OneSignal supports the intended stable provider idempotency key and define ambiguous-response reconciliation.
- Implement transactional service-only persistence and server-generated claim tokens; offline rehearsal is not an integration test.
- Implement safe server-time finalization and late-approved-score reconciliation before Ghost/Chicken announcements.
- Verify the event-key format against actual outbox rows, game-title mapping, user identity and operator visibility.
- No live notifications should be sent until an explicit production rollout decision.
