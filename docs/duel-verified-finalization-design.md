# Duel Phase 2 — secure finalization integration plan (review only)

**Status:** Design only. No production migration, RPC replacement, awards, or push enabled.
**References:** Issue #123 and draft PR #126.

## Verified source and matching

- GitHub refresh job writes the immutable `secret-score-evidence.json` journal from the approved iScored feed. A trusted backend job reads this file, never accepting score IDs, scores, names, or timestamps from a browser.
- Use server-side `arcade_duels` rows for game ID, both player IDs, creation time, acceptance time, and deadline. Resolve each player's canonical iScored handle server-side from `arcade_private.player_pass_players`; do not trust user-supplied initials.
- The earliest verified submission for each player matching game and Duel window is locked. Filter by submission time (with explicit UTC offset), not approval/observation time. Allow late approval for on-time submissions.
- Existing two Dec 3 accepted Duels target Thursday Dec 10 per current scheduling policy. **Do not silently change existing dates.** The user has requested a separate review of the Thursday-to-next-Thursday rule.
- Eligibility starts at Duel issuance (not acceptance), per approved specification; only accepted Duels can finalize. Use an exclusive deadline and explicit timezones. A score at the deadline is late.
- Both scores: finalize immediately after both are verified, including ties. One score: remain pending until deadline; then win versus THE GHOST, absent score NULL. Neither: expire without a winner. Once finalized, later approvals never alter result.

## Atomic transaction boundary

Proposed service-only RPC accepts `duel_id` plus trusted evidence references and a deterministic result digest, but **must independently verify evidence** from a server-maintained trusted evidence table or a signed/ingested approved journal; never rely solely on caller-provided score values. The RPC must be callable by `service_role` only, with explicit REVOKE from PUBLIC, anon, and authenticated. If the database cannot independently verify the evidence, use a privileged server worker to validate evidence and transactionally insert immutable evidence snapshots before calling RPC.

1. Acquire row lock: `SELECT ... FROM arcade_duels WHERE id = ... FOR UPDATE`.
2. If already closed, return existing event/result; never emit another event.
3. Validate accepted status, exact player IDs/handles, game, issued time, deadline, verified score IDs and values, and that selected scores are first qualifying attempts. Missing score is NULL, never zero.
4. Check current time for one-score Ghost/no-score expiry. Both verified can close early.
5. Persist both score IDs and the decision reason in a durable **result evidence** table (migration required). Existing `arcade_duel_public_events` lacks score-ID columns, so it alone is insufficient for full audit.
6. Update Duel status and insert exactly one completed/expired event in the same transaction. Existing unique index on `arcade_duel_public_events(duel_id,event_type)` is a useful duplicate guard, but also enforce a unique terminal result per Duel across completed/expired.
7. Send any push only **after commit** through a durable outbox with unique event key. Separate event publication from provider delivery; retry carefully without generating a second trophy or result.
8. Badge/trophy evaluation must read immutable completed results, use unique award keys, and never issue from unverified previews.

## Current production schema findings (read-only audit Dec 4)

- `arcade_duels` has no locked first-score IDs, no final-result score IDs, and no finalized timestamp.
- `arcade_duel_public_events` supports nullable `challenger_score` and `opponent_score` and has `UNIQUE (duel_id,event_type)`; it does **not** record approved score IDs.
- Existing `arcade_duel_finalize_verified` is service-role only, but accepts raw score integers and an operator ID and refuses to finalize before deadline. It cannot safely implement the approved policy as-is.
- Both real Duels are still accepted; do not call the legacy finalizer or alter their deadlines during review.

## Fail-closed cases

No verified journal, malformed/offset-naive timestamp, conflicting immutable evidence, missing Player Pass mapping, wrong game, no score ID, negative score, unknown status, ambiguous duplicate earliest submission, or unavailable backend -> do not finalize or send a push. Keep explicit logs for investigation. An approved score with an earlier submission timestamp may arrive after a run; no score should be inferred from its absence before the deadline.

## Pre-merge validation gates

- Offline unit tests for first attempt, ties, DST, Central/Eastern, pre-issuance exclusion, cutoff, late approval, no-show, both absent, idempotent replays and concurrent workers.
- Staging migration and two-worker race test. Confirm only one terminal event and one award ledger key.
- Security audit of RPC grants and SECURITY DEFINER search path; no browser access to privileged finalize.
- Confirm actual OneSignal delivery behavior, retries, and failure logging without sending test pushes to real players.
- Dry-run against FO/RDG and KAK/POD evidence. Confirm no production state change until explicit rollout.
