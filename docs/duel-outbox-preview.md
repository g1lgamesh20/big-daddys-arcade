# Staging Duel outbox preview (read-only)

This is an **offline preview**, not an operational OneSignal sender. It joins the immutable terminal result and its queued outbox event to Duel participants. The game's friendly display name must be resolved from a trusted game catalog, not guessed from a numeric ID.

Read-only staging query for inspecting terminal results (no writes):

```sql
SELECT o.event_key, o.duel_id::text AS duel_id,
       o.event_type AS outbox_event_type,
       d.status, d.challenger_handle, d.opponent_handle, d.game_id,
       r.reason, r.winner, r.challenger_score, r.opponent_score
FROM arcade_duel_test.result_outbox o
JOIN arcade_duel_test.results r ON r.duel_id = o.duel_id
JOIN arcade_duel_test.duels d ON d.id = o.duel_id
ORDER BY o.created_at DESC;
```

Pass a single result dictionary (with `game_id` optionally present) into `tools/duel_outbox_preview.py:preview_result(row, game_name=...)`. A terminal `both-verified` result maps to challenger victory, challenged-player backfire, or tie, with score/winner validation.

`ghost` and `no-submissions` are **blocked by default**. The preview requires explicit `approvals_reconciled=True`, which is only a test parameter; a real sender must derive this from a trusted, persisted approval-reconciliation workflow, not a caller flag. Declines and unanswered challenges are not represented by the current staging result schema and are deliberately rejected rather than inferred.

The preview never writes to the outbox, claims an event, sends a push, or treats its output as proof of delivery. Next steps: server-side approval gate, atomic lease-based outbox claim, stored frozen message body, and provider acknowledgement with retry rules.
