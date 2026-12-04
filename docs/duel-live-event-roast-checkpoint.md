# Duel live-event Roast Roulette checkpoint — 2026-12-04

Read-only production SQL audit, followed by **branch-only** offline code. No production changes or notifications.

## Confirmed deployed finalization behavior

`public.arcade_duel_finalize_verified` verifies operator admin identity, locks an accepted Duel, requires score deadline passed, accepts two nonnegative operator-provided integer scores, calculates winner, inserts a `duel-public:<uuid>:completed` event with score/detail columns, and changes Duel status to completed. It does **not** independently check original iScored submission evidence or late approvals.

`arcade_duel_claim_public_push` handles only issued/accepted/declined; its claim can be reclaimed after five minutes. `duel-operator-results` separately sends completed events using a deterministic OneSignal UUID idempotency key. No Friday 9 AM automatic results scheduler was demonstrated.

## Branch additions

- `tools/duel_live_event_roast_preview.py`: adapts existing `duel_announcement_copy.announcement` to the **actual** production `arcade_duel_public_events` completed-event fields and event key. It is preview-only, requires an explicit independent-evidence confirmation flag, rejects wrong winner/scores, and refuses claimed/delivered events.
- `tools/test_duel_live_event_roast_preview.py`: 11 unit tests for backfire, challenger win, tie, stable copy, and safety gates.

**Important:** `evidence_confirmed=True` is a caller assertion, not an actual independent verification. This preview must not be wired to delivery until an evidence-checking server component is implemented.

## Critical existing evidence limitation

`tools/iscored_submission_evidence_audit.py` (main) explicitly records that the public iScored `date` may represent **approval** time rather than immutable original submission time. Field-name inference is insufficient to prove a score was submitted before the Thursday midnight Eastern cutoff. Missing scores must not automatically produce Ghost/Chicken outcomes, and post-cutoff approvals must not automatically disqualify an on-time submission.

## Minimal next step

Investigate whether an authoritative iScored submission-time audit trail is already available from the existing admin integration. Until that is established, keep Friday result announcements operator-reviewed; add Roast Roulette to the existing completed event path only after verified evidence and delivery timing are settled.
