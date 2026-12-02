# Personal Push — Small-Arcade Exception Review (REVIEW ONLY)

**Scale:** Approximately 15 personally verified players. Operator verifies Player Pass registration directly by code or phone. Keep administration minimal.

**Status:** Documentation only. No delivery activation, database changes, or production rollout.

## Minimal safe approach

1. Continue using existing Player Pass identity and per-player notification toggles. No new registration system, dashboard, or multi-state quarantine service.
2. Trusted backend must verify approved iScored scores, current medal ownership, and comment/reaction moderation before enqueuing.
3. If a social event references an unresolved score, **hold that stream cursor**. Do not send or silently skip the event.
4. Record only a minimal operator-facing diagnostic: event stream, event ID, score ID, and a reason code. Never log credentials, OneSignal subscription IDs, or personal registration codes.
5. Operator reviews the exception when convenient. If approval or medal ownership is confirmed, process idempotently. If the event is definitively ineligible, an explicit operator-reviewed skip can advance the cursor. Unknown remains held.
6. No automatic retries of uncertain OneSignal sends. Keep deterministic event keys and the existing outbox duplicate protection.
7. Keep Give Props two-hour digest out of the sender until implemented; don't turn on individual Props pushes as a shortcut.

## No unnecessary complexity
- No new quarantine table or workflow in this phase.
- No automated case management or additional player login.
- No automatic timeout that discards unresolved events.
- No production migration until the operator approves controlled rollout.

## Open prerequisite
Verify iScored's exact approval and full-feed semantics. A score absent from
the current Top-3 index may be pending, displaced, rejected, or missing.
The operator must have authoritative evidence before skipping it.

## Later, only if actually needed
If held events repeatedly block the stream, add a tiny operator-only
review mechanism with an auditable decision and safe cursor advance.
Do not implement a general-purpose quarantine system for ~15 players.

**Release gate:** Keep the draft worker's verification barrier in place until
source authenticity, approval status, moderation, recipient binding, and
preferences are independently checked. No live sends without approval.
