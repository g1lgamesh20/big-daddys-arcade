# Personal push — trusted event ingestion contract (review only)

The browser must NEVER call the personal notification outbox directly.

## Source adapters still required
1. **Verified scores:** read the authoritative iScored score snapshot. Build a server-only map keyed by numeric score ID with `{scoreId, ownerHandle, verified, isMedal}`. Confirm `isMedal` from the current medal award calculation, not a user claim. If score ID is missing or ambiguous, suppress notification.
2. **Score Trash Talk:** read new rows from `public.arcade_comments` after the activation cursor, map `id,score_id,player_initials,created_at,is_hidden` to the pure event input `{kind:"comment",id,score_id,player_initials,occurred_at:created_at,is_hidden}`.
3. **Props:** read new rows from `public.arcade_reaction_events`, map `id,score_id,player_initials,occurred_at,event_action,new_reaction` to `{kind:"reaction",...}`. Confirm actual reaction action vocabulary before enabling; currently only `add` is accepted.
4. **Achievements:** use the verified award unlock event stream, not a recomputed list of all trophies. Require stable awardKey, verified=true, ownerHandle, trophyName and occurred_at.
5. **Player resolution:** resolve `recipient_handle` to a unique `arcade_private.player_pass_players.iscored_handle` server-side; fail closed on zero or multiple matches.
6. **Idempotency:** insert each event_key + player_id only once into the private outbox. No updates that reactivate sent events.
7. **Cutoff:** use an explicit activation timestamp for source filtering and outbox claim; do not replay existing achievements or social history.

## Verification blockers
- The live `arcade_comments` and `arcade_reaction_events` tables are confirmed, but the authoritative iScored medal ownership adapter is **not yet implemented**.
- The source of verified achievement unlock events is **not yet wired**.
- The two-hour Props digest sender remains separate and is not ready.
- Staging schema/RPC and tests must pass before any production migration or OneSignal send.
- OneSignal subscription ownership still relies on the operator-accepted private Player Pass trust model, not cryptographic attestation.

## Safety
No event ingestion endpoints may accept arbitrary player IDs, score owners, message bodies, or recipient subscriptions from clients. Never send broad OneSignal segments for personal notifications.

## Trusted snapshot adapter staged
- `personal-push-medal-snapshot.js` resolves exact numeric score IDs from `medals.json.alerts` only when the caller attests that the JSON came from the trusted GitHub iScored update job.
- The current file is a **latest-100 alert snapshot**, not a full medal ownership registry. A missing score ID must produce no notification, not a guessed recipient.
- Conflicting owner/rank records for the same score ID fail closed. New tests cover missing, untrusted and conflicting records.
- This is not yet hooked into a server ingestion worker. No live data is sent to OneSignal.
