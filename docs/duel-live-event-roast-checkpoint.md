# Duel live-event Roast Roulette checkpoint — 2026-12-04

Read-only production SQL audit, followed by **branch-only** offline code. No production changes or notifications.

## Confirmed deployed finalization behavior

`public.arcade_duel_finalize_verified` verifies operator admin identity, locks an accepted Duel, requires score deadline passed, accepts two nonnegative operator-provided integer scores, calculates winner, inserts a `duel-public:<uuid>:completed` event with score/detail columns, and changes Duel status to completed. It does **not** independently check original iScored submission evidence or late approvals.

`arcade_duel_claim_public_push` handles only issued/accepted/declined; its claim can be reclaimed after five minutes. `duel-operator-results` separately sends completed events using a deterministic OneSignal UUID idempotency key. No Friday 9 AM automatic results scheduler was demonstrated.

## Branch additions

- `tools/duel_live_event_roast_preview.py`: adapts existing `duel_announcement_copy.announcement` to the **actual** production `arcade_duel_public_events` completed-event fields and event key. It is preview-only, requires an explicit independent-evidence confirmation flag, rejects wrong winner/scores, and refuses claimed/delivered events.
- `tools/test_duel_live_event_roast_preview.py`: 11 unit tests for backfire, challenger win, tie, stable copy, and safety gates.

**Important:** `evidence_confirmed=True` is a caller assertion, not an actual independent verification. This preview must not be wired to delivery until an evidence-checking server component is implemented.

## Confirmed iScored timestamp contract (Dan, 2026-11-19)

Dan confirmed that the API `date` represents original score submission time after he fixed an approval-overwrite bug. Naive API timestamps use **America/Chicago** (Central), converted to **America/New_York** for Duel cutoffs. This is already implemented and regression-tested in main at `tools/iscored_timestamp.py` and `tools/test_iscored_timestamp.py`, including winter/summer midnight boundaries. **Do not reopen the resolved provider semantics question.**

The remaining engineering task is to **reuse this parser and the approved-score API feed in the existing Duel finalization path**. Pre-fix historical rows can be unreliable; pending scores are not visible in the public approved feed, so allow the agreed approval grace/reconciliation before negative Ghost/Chicken decisions.

## Minimal next step

Reuse the already-confirmed iScored Central-to-Eastern timestamp helper and approved-score feed to verify on-time Duel scores; preserve approval grace and operator review for unresolved pending submissions. Then integrate Roast Roulette into the existing completed-event path.
